use std::{error::Error, sync::Arc};

use crate::hud::{Hud, HudInfo, scene_rect};
use crate::signals::{CAPACITY, PARTICLE_COUNT};
use winit::{dpi::PhysicalSize, window::Window};

const PARTICLE_STRIDE: u64 = 32;
const TRAIL_FORMAT: wgpu::TextureFormat = wgpu::TextureFormat::Rgba16Float;
const TRAIL_MAX_EDGE: u32 = 1600;

pub struct Renderer {
    window: Arc<Window>,
    instance: wgpu::Instance,
    surface: wgpu::Surface<'static>,
    config: wgpu::SurfaceConfiguration,
    minimized: bool,
    device: wgpu::Device,
    queue: wgpu::Queue,
    frame: wgpu::Buffer,
    frame_group: wgpu::BindGroup,
    particles: wgpu::Buffer,
    storage_group: wgpu::BindGroup,
    particle_read_group: wgpu::BindGroup,
    texture_layout: wgpu::BindGroupLayout,
    sampler: wgpu::Sampler,
    history: [TrailTarget; 2],
    previous: usize,
    clear_trails: bool,
    simulate: wgpu::ComputePipeline,
    fade: wgpu::RenderPipeline,
    streaks: wgpu::RenderPipeline,
    scene: wgpu::RenderPipeline,
    signal_buffer: wgpu::Buffer,
    signal_group: wgpu::BindGroup,
    signal_trail: wgpu::RenderPipeline,
    signal_head: wgpu::RenderPipeline,
    pub hud: Hud,
    show_hud: bool,
    viewport: [u32; 4],
}

struct TrailTarget {
    view: wgpu::TextureView,
    sample: wgpu::BindGroup,
}

impl TrailTarget {
    fn pair(
        device: &wgpu::Device,
        viewport: [u32; 4],
        layout: &wgpu::BindGroupLayout,
        sampler: &wgpu::Sampler,
    ) -> [Self; 2] {
        let [_, _, w, h] = viewport;
        let scale = (TRAIL_MAX_EDGE as f32 / w.max(h).max(1) as f32).min(1.0);
        let size = wgpu::Extent3d {
            width: (w as f32 * scale).round().max(1.0) as u32,
            height: (h as f32 * scale).round().max(1.0) as u32,
            depth_or_array_layers: 1,
        };
        // Newly allocated WebGPU textures read as zero, including after a resize.
        ["trail A", "trail B"].map(|label| {
            let texture = device.create_texture(&wgpu::TextureDescriptor {
                label: Some(label),
                size,
                mip_level_count: 1,
                sample_count: 1,
                dimension: wgpu::TextureDimension::D2,
                format: TRAIL_FORMAT,
                usage: wgpu::TextureUsages::TEXTURE_BINDING
                    | wgpu::TextureUsages::RENDER_ATTACHMENT,
                view_formats: &[],
            });
            let view = texture.create_view(&Default::default());
            let sample = device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some(label),
                layout,
                entries: &[
                    wgpu::BindGroupEntry {
                        binding: 0,
                        resource: wgpu::BindingResource::TextureView(&view),
                    },
                    wgpu::BindGroupEntry {
                        binding: 1,
                        resource: wgpu::BindingResource::Sampler(sampler),
                    },
                ],
            });
            Self { view, sample }
        })
    }
}

fn buffer_binding(
    device: &wgpu::Device,
    buffer: &wgpu::Buffer,
    ty: wgpu::BufferBindingType,
    visibility: wgpu::ShaderStages,
    label: &str,
) -> (wgpu::BindGroupLayout, wgpu::BindGroup) {
    let layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
        label: Some(label),
        entries: &[wgpu::BindGroupLayoutEntry {
            binding: 0,
            visibility,
            ty: wgpu::BindingType::Buffer {
                ty,
                has_dynamic_offset: false,
                min_binding_size: None,
            },
            count: None,
        }],
    });
    let group = device.create_bind_group(&wgpu::BindGroupDescriptor {
        label: Some(label),
        layout: &layout,
        entries: &[wgpu::BindGroupEntry {
            binding: 0,
            resource: buffer.as_entire_binding(),
        }],
    });
    (layout, group)
}

fn render_pipeline(
    device: &wgpu::Device,
    layout: &wgpu::PipelineLayout,
    shader: &wgpu::ShaderModule,
    vertex: (&str, &[wgpu::VertexBufferLayout<'_>]),
    fragment: &str,
    target: wgpu::ColorTargetState,
) -> wgpu::RenderPipeline {
    device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some(fragment),
        layout: Some(layout),
        vertex: wgpu::VertexState {
            module: shader,
            entry_point: Some(vertex.0),
            buffers: vertex.1,
            compilation_options: Default::default(),
        },
        primitive: Default::default(),
        depth_stencil: None,
        multisample: Default::default(),
        fragment: Some(wgpu::FragmentState {
            module: shader,
            entry_point: Some(fragment),
            targets: &[Some(target)],
            compilation_options: Default::default(),
        }),
        multiview_mask: None,
        cache: None,
    })
}

fn color_pass<'a>(
    encoder: &'a mut wgpu::CommandEncoder,
    label: &str,
    view: &wgpu::TextureView,
) -> wgpu::RenderPass<'a> {
    encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
        label: Some(label),
        color_attachments: &[Some(wgpu::RenderPassColorAttachment {
            view,
            depth_slice: None,
            resolve_target: None,
            ops: wgpu::Operations {
                load: wgpu::LoadOp::Clear(wgpu::Color::TRANSPARENT),
                store: wgpu::StoreOp::Store,
            },
        })],
        ..Default::default()
    })
}

impl Renderer {
    pub async fn new(window: Arc<Window>) -> Result<Self, Box<dyn Error>> {
        let size = window.inner_size();
        let instance = wgpu::Instance::new(wgpu::InstanceDescriptor::new_without_display_handle());
        let surface = instance.create_surface(window.clone())?;
        let adapter = instance
            .request_adapter(&wgpu::RequestAdapterOptions {
                compatible_surface: Some(&surface),
                ..Default::default()
            })
            .await?;
        let (device, queue) = adapter
            .request_device(&wgpu::DeviceDescriptor {
                label: Some("plasma reactor"),
                required_limits: wgpu::Limits::default().using_resolution(adapter.limits()),
                ..Default::default()
            })
            .await?;
        let mut config = surface
            .get_default_config(&adapter, size.width.max(1), size.height.max(1))
            .ok_or("No presentation configuration for this window")?;
        config.format = surface
            .get_capabilities(&adapter)
            .formats
            .into_iter()
            .find(wgpu::TextureFormat::is_srgb)
            .ok_or("The reactor needs an sRGB output surface")?;
        config.present_mode = wgpu::PresentMode::Fifo;
        let minimized = size.width == 0 || size.height == 0;
        if !minimized {
            surface.configure(&device, &config);
        }

        let frame = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("frame uniforms"),
            size: 32,
            usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        let (frame_layout, frame_group) = buffer_binding(
            &device,
            &frame,
            wgpu::BufferBindingType::Uniform,
            wgpu::ShaderStages::VERTEX_FRAGMENT | wgpu::ShaderStages::COMPUTE,
            "frame uniforms",
        );
        let particles = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("particle state"),
            size: u64::from(PARTICLE_COUNT) * PARTICLE_STRIDE,
            usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::VERTEX,
            mapped_at_creation: false,
        });
        let (storage_layout, storage_group) = buffer_binding(
            &device,
            &particles,
            wgpu::BufferBindingType::Storage { read_only: false },
            wgpu::ShaderStages::COMPUTE,
            "particle state",
        );
        let (particle_read_layout, particle_read_group) = buffer_binding(
            &device,
            &particles,
            wgpu::BufferBindingType::Storage { read_only: true },
            wgpu::ShaderStages::VERTEX,
            "signal tracer positions",
        );
        let texture_layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("sample linear history"),
            entries: &[
                wgpu::BindGroupLayoutEntry {
                    binding: 0,
                    visibility: wgpu::ShaderStages::FRAGMENT,
                    ty: wgpu::BindingType::Texture {
                        sample_type: wgpu::TextureSampleType::Float { filterable: true },
                        view_dimension: wgpu::TextureViewDimension::D2,
                        multisampled: false,
                    },
                    count: None,
                },
                wgpu::BindGroupLayoutEntry {
                    binding: 1,
                    visibility: wgpu::ShaderStages::FRAGMENT,
                    ty: wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Filtering),
                    count: None,
                },
            ],
        });
        let sampler = device.create_sampler(&wgpu::SamplerDescriptor {
            label: Some("trail filter"),
            mag_filter: wgpu::FilterMode::Linear,
            min_filter: wgpu::FilterMode::Linear,
            ..Default::default()
        });
        let viewport = scene_rect([config.width, config.height], window.scale_factor() as f32);
        let history = TrailTarget::pair(&device, viewport, &texture_layout, &sampler);
        let signal_buffer = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("work signal slots"),
            size: std::mem::size_of::<[[f32; 4]; CAPACITY]>() as u64,
            usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        let (signal_layout, signal_group) = buffer_binding(
            &device,
            &signal_buffer,
            wgpu::BufferBindingType::Uniform,
            wgpu::ShaderStages::VERTEX,
            "work signal slots",
        );
        let hud = Hud::new(&device, &queue, config.format);

        let shader = |label, source: &'static str| {
            device.create_shader_module(wgpu::ShaderModuleDescriptor {
                label: Some(label),
                source: wgpu::ShaderSource::Wgsl(source.into()),
            })
        };
        let particle_shader = shader(
            "particle field",
            concat!(
                include_str!("shaders/common.wgsl"),
                "\n",
                include_str!("shaders/particles.wgsl")
            ),
        );
        let feedback_shader = shader(
            "trail feedback",
            concat!(
                include_str!("shaders/common.wgsl"),
                "\n",
                include_str!("shaders/feedback.wgsl")
            ),
        );
        let scene_shader = shader(
            "plasma composite",
            concat!(
                include_str!("shaders/common.wgsl"),
                "\n",
                include_str!("shaders/scene.wgsl")
            ),
        );
        let signal_shader = shader(
            "work signal tracers",
            concat!(
                include_str!("shaders/common.wgsl"),
                "\n",
                include_str!("shaders/signal.wgsl")
            ),
        );
        let layout = |label, groups: &[Option<&wgpu::BindGroupLayout>]| {
            device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
                label: Some(label),
                bind_group_layouts: groups,
                immediate_size: 0,
            })
        };
        let compute_layout = layout(
            "particle integration",
            &[Some(&frame_layout), Some(&storage_layout)],
        );
        let simulate = device.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
            label: Some("particle integration"),
            layout: Some(&compute_layout),
            module: &particle_shader,
            entry_point: Some("cs_step"),
            compilation_options: Default::default(),
            cache: None,
        });
        let sample_layout = layout("fullscreen", &[Some(&frame_layout), Some(&texture_layout)]);
        let signal_draw_layout = layout(
            "work signal tracers",
            &[
                Some(&frame_layout),
                Some(&particle_read_layout),
                Some(&signal_layout),
            ],
        );
        let draw_layout = layout("particle streaks", &[Some(&frame_layout)]);
        let fade = render_pipeline(
            &device,
            &sample_layout,
            &feedback_shader,
            ("vs_full", &[]),
            "fs_feedback",
            TRAIL_FORMAT.into(),
        );
        let scene = render_pipeline(
            &device,
            &sample_layout,
            &scene_shader,
            ("vs_full", &[]),
            "fs_scene",
            config.format.into(),
        );
        let additive = wgpu::BlendComponent {
            src_factor: wgpu::BlendFactor::One,
            dst_factor: wgpu::BlendFactor::One,
            operation: wgpu::BlendOperation::Add,
        };
        let streaks = render_pipeline(
            &device,
            &draw_layout,
            &particle_shader,
            (
                "vs_particle",
                &[wgpu::VertexBufferLayout {
                    array_stride: PARTICLE_STRIDE,
                    step_mode: wgpu::VertexStepMode::Instance,
                    attributes: &wgpu::vertex_attr_array![0 => Float32x4, 1 => Float32x4],
                }],
            ),
            "fs_particle",
            wgpu::ColorTargetState {
                format: TRAIL_FORMAT,
                blend: Some(wgpu::BlendState {
                    color: additive,
                    alpha: wgpu::BlendComponent::REPLACE,
                }),
                write_mask: wgpu::ColorWrites::ALL,
            },
        );
        let signal_pipeline = |fragment, format| {
            render_pipeline(
                &device,
                &signal_draw_layout,
                &signal_shader,
                ("vs_signal", &[]),
                fragment,
                wgpu::ColorTargetState {
                    format,
                    blend: Some(wgpu::BlendState {
                        color: additive,
                        alpha: wgpu::BlendComponent::REPLACE,
                    }),
                    write_mask: wgpu::ColorWrites::COLOR,
                },
            )
        };
        let signal_trail = signal_pipeline("fs_signal_trail", TRAIL_FORMAT);
        let signal_head = signal_pipeline("fs_signal_head", config.format);
        Ok(Self {
            window,
            instance,
            surface,
            config,
            minimized,
            device,
            queue,
            frame,
            frame_group,
            particles,
            storage_group,
            particle_read_group,
            texture_layout,
            sampler,
            history,
            previous: 0,
            clear_trails: true,
            simulate,
            fade,
            streaks,
            scene,
            signal_buffer,
            signal_group,
            signal_trail,
            signal_head,
            hud,
            show_hud: true,
            viewport,
        })
    }

    pub fn action(&self, cursor: [f32; 2]) -> Option<&crate::hud::Action> {
        if !self.show_hud {
            return None;
        }
        self.hud.action(cursor)
    }

    pub fn reset_view(&mut self) {
        self.hud.clear_targets();
        self.clear_trails = true;
    }

    pub fn toggle_hud(&mut self) {
        self.show_hud = !self.show_hud;
        self.hud.clear_targets();
        self.resize(self.window.inner_size());
    }

    pub fn resize(&mut self, size: PhysicalSize<u32>) {
        if size.width == 0 || size.height == 0 {
            self.minimized = true;
            return;
        }
        let viewport = if self.show_hud {
            scene_rect([size.width, size.height], self.window.scale_factor() as f32)
        } else {
            [0, 0, size.width, size.height]
        };
        if !self.minimized
            && (self.config.width, self.config.height) == (size.width, size.height)
            && self.viewport == viewport
        {
            return;
        }
        self.hud.clear_targets();
        self.minimized = false;
        self.viewport = viewport;
        self.config.width = size.width;
        self.config.height = size.height;
        self.surface.configure(&self.device, &self.config);
        self.history =
            TrailTarget::pair(&self.device, viewport, &self.texture_layout, &self.sampler);
        self.previous = 0;
    }

    pub fn draw(
        &mut self,
        time: f32,
        dt: f32,
        impulse: f32,
        signals: &[[f32; 4]; CAPACITY],
        info: &HudInfo<'_>,
    ) -> Result<(), Box<dyn Error>> {
        if self.minimized {
            return Ok(());
        }
        let (surface_frame, suboptimal) = match self.surface.get_current_texture() {
            wgpu::CurrentSurfaceTexture::Success(frame) => (frame, false),
            wgpu::CurrentSurfaceTexture::Suboptimal(frame) => (frame, true),
            wgpu::CurrentSurfaceTexture::Lost => {
                self.surface = self.instance.create_surface(self.window.clone())?;
                self.surface.configure(&self.device, &self.config);
                return Ok(());
            }
            wgpu::CurrentSurfaceTexture::Outdated => {
                self.surface.configure(&self.device, &self.config);
                return Ok(());
            }
            wgpu::CurrentSurfaceTexture::Timeout | wgpu::CurrentSurfaceTexture::Occluded => {
                return Ok(());
            }
            wgpu::CurrentSurfaceTexture::Validation => {
                return Err("Surface acquisition failed validation".into());
            }
        };

        let [x, y, w, h] = self.viewport;
        let (width, height) = (w.max(1) as f32, h.max(1) as f32);
        let wireframe = if info.wireframe { 1.0 } else { 0.0 };
        let uniforms = [
            width,
            height,
            time,
            dt,
            impulse,
            width / height,
            wireframe,
            info.qwen.map_or(0.0, |frame| frame.ring()),
        ];
        self.queue
            .write_buffer(&self.frame, 0, bytemuck::cast_slice(&uniforms));
        self.queue
            .write_buffer(&self.signal_buffer, 0, bytemuck::cast_slice(signals));
        if self.show_hud {
            self.hud.prepare(
                &self.device,
                &self.queue,
                [self.config.width, self.config.height],
                self.window.scale_factor() as f32,
                info,
            );
        }
        let mut encoder = self.device.create_command_encoder(&Default::default());
        {
            let mut compute = encoder.begin_compute_pass(&wgpu::ComputePassDescriptor {
                label: Some("integrate magnetic field"),
                timestamp_writes: None,
            });
            compute.set_pipeline(&self.simulate);
            compute.set_bind_group(0, &self.frame_group, &[]);
            compute.set_bind_group(1, &self.storage_group, &[]);
            compute.dispatch_workgroups(PARTICLE_COUNT.div_ceil(64), 1, 1);
        }
        let next = 1 - self.previous;
        {
            let mut pass = color_pass(
                &mut encoder,
                "advect trails and add streaks",
                &self.history[next].view,
            );
            pass.set_bind_group(0, &self.frame_group, &[]);
            if !self.clear_trails {
                pass.set_pipeline(&self.fade);
                pass.set_bind_group(1, &self.history[self.previous].sample, &[]);
                pass.draw(0..3, 0..1);
            }
            self.clear_trails = false;
            pass.set_pipeline(&self.streaks);
            pass.set_vertex_buffer(0, self.particles.slice(..));
            pass.draw(0..6, 0..PARTICLE_COUNT);
            pass.set_pipeline(&self.signal_trail);
            pass.set_bind_group(1, &self.particle_read_group, &[]);
            pass.set_bind_group(2, &self.signal_group, &[]);
            pass.draw(0..6, 0..CAPACITY as u32);
        }
        let output = surface_frame.texture.create_view(&Default::default());
        {
            let mut pass = color_pass(&mut encoder, "composite plasma surface", &output);
            pass.set_pipeline(&self.scene);
            pass.set_viewport(x as f32, y as f32, width, height, 0., 1.);
            pass.set_bind_group(0, &self.frame_group, &[]);
            pass.set_bind_group(1, &self.history[next].sample, &[]);
            pass.draw(0..3, 0..1);
            pass.set_pipeline(&self.signal_head);
            pass.set_bind_group(1, &self.particle_read_group, &[]);
            pass.set_bind_group(2, &self.signal_group, &[]);
            pass.draw(0..6, 0..CAPACITY as u32);
            if self.show_hud {
                pass.set_viewport(
                    0.,
                    0.,
                    self.config.width as f32,
                    self.config.height as f32,
                    0.,
                    1.,
                );
                self.hud.render(&mut pass);
            }
        }
        self.queue.submit([encoder.finish()]);
        self.window.pre_present_notify();
        surface_frame.present();
        self.previous = next;
        if suboptimal {
            self.surface.configure(&self.device, &self.config);
        }
        Ok(())
    }
}
