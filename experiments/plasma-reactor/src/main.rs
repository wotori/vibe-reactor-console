mod events;
mod hud;
mod options;
mod renderer;
mod satellites;

use std::{error::Error, sync::Arc, time::Instant};
use winit::{
    application::ApplicationHandler,
    dpi::LogicalSize,
    event::{ElementState, KeyEvent, WindowEvent},
    event_loop::{ActiveEventLoop, EventLoop},
    keyboard::{Key, KeyCode, NamedKey, PhysicalKey},
    window::{Window, WindowId},
};

type AppError = Box<dyn Error>;

struct Inputs {
    wireframe: bool,
    server: Option<events::EventServer>,
    source: Option<(String, String)>,
}

struct Reactor {
    wireframe: bool,
    window: Arc<Window>,
    renderer: renderer::Renderer,
    last_frame: Instant,
    time: f32,
    impulse: f32,
    occluded: bool,
    server: Option<events::EventServer>,
    api_label: String,
    satellites: satellites::Satellites,
}

impl Reactor {
    fn open(event_loop: &ActiveEventLoop, inputs: Inputs) -> Result<Self, AppError> {
        let attributes = Window::default_attributes()
            .with_title("Plasma Reactor · DEV/OS")
            .with_inner_size(LogicalSize::new(1140.0, 690.0));
        let window = Arc::new(event_loop.create_window(attributes)?);
        let mut renderer = futures_lite::future::block_on(renderer::Renderer::new(window.clone()))?;
        if let Some((name, text)) = inputs.source {
            renderer.hud.set_source(name, text);
        }
        let api_label = inputs.server.as_ref().map_or_else(
            || "OFF".to_owned(),
            |server| format!("127.0.0.1:{}", server.port()),
        );
        Ok(Self {
            wireframe: inputs.wireframe,
            window,
            renderer,
            last_frame: Instant::now(),
            time: 0.0,
            impulse: 0.0,
            occluded: false,
            server: inputs.server,
            api_label,
            satellites: Default::default(),
        })
    }

    fn request_frame(&self) {
        let size = self.window.inner_size();
        if !self.occluded && size.width > 0 && size.height > 0 {
            self.window.request_redraw();
        }
    }

    fn draw(&mut self) -> Result<(), AppError> {
        if self.occluded {
            return Ok(());
        }
        let now = Instant::now();
        // Resume gently after moving the window, sleeping, or attaching a debugger.
        let dt = (now - self.last_frame).as_secs_f32().min(0.05);
        self.last_frame = now;
        self.time += dt;
        if let Some(server) = &self.server {
            for event in std::iter::from_fn(|| server.try_recv()).take(64) {
                self.satellites
                    .insert(&event.id, &event.source, event.demo, event.received_at);
                if now
                    .saturating_duration_since(event.received_at)
                    .as_secs_f32()
                    < 1.0
                {
                    self.impulse = 1.0;
                }
            }
        }
        self.satellites.update(now);
        let latest = self.satellites.latest();
        let info = hud::HudInfo {
            wireframe: self.wireframe,
            active: self.satellites.len(),
            latest: latest.map(|(source, _)| source),
            demo: latest.is_some_and(|(_, demo)| demo),
            api: &self.api_label,
        };
        self.renderer.draw(
            self.time,
            dt,
            self.impulse,
            &self.satellites.positions(now),
            &info,
        )?;
        self.impulse *= (-2.2 * dt).exp();
        self.request_frame();
        Ok(())
    }
}

#[derive(Default)]
struct App {
    reactor: Option<Reactor>,
    error: Option<AppError>,
    inputs: Option<Inputs>,
}

impl ApplicationHandler for App {
    fn resumed(&mut self, event_loop: &ActiveEventLoop) {
        let Some(inputs) = self.inputs.take() else {
            return;
        };
        match Reactor::open(event_loop, inputs) {
            Ok(reactor) => {
                reactor.request_frame();
                self.reactor = Some(reactor);
            }
            Err(error) => {
                self.error = Some(error);
                event_loop.exit();
            }
        }
    }

    fn window_event(&mut self, event_loop: &ActiveEventLoop, id: WindowId, event: WindowEvent) {
        let Some(reactor) = self.reactor.as_mut() else {
            return;
        };
        if reactor.window.id() != id {
            return;
        }
        match event {
            WindowEvent::CloseRequested => event_loop.exit(),
            WindowEvent::KeyboardInput {
                event:
                    KeyEvent {
                        logical_key,
                        physical_key,
                        state: ElementState::Pressed,
                        repeat: false,
                        ..
                    },
                ..
            } => match logical_key {
                _ if physical_key == PhysicalKey::Code(KeyCode::KeyW) => {
                    reactor.wireframe = !reactor.wireframe;
                    reactor.request_frame();
                }
                Key::Named(NamedKey::Escape) => event_loop.exit(),
                Key::Named(NamedKey::Space) => reactor.impulse = 1.0,
                Key::Named(NamedKey::Tab) => {
                    reactor.renderer.toggle_hud();
                    reactor.request_frame();
                }
                _ => {}
            },
            WindowEvent::Resized(size) => {
                reactor.renderer.resize(size);
                reactor.request_frame();
            }
            WindowEvent::Occluded(hidden) => {
                reactor.occluded = hidden;
                reactor.last_frame = Instant::now();
                reactor.request_frame();
            }
            WindowEvent::RedrawRequested => {
                if let Err(error) = reactor.draw() {
                    self.error = Some(error);
                    event_loop.exit();
                }
            }
            _ => {}
        }
    }
}

fn main() -> Result<(), AppError> {
    let Some(options) = options::Options::parse(std::env::args_os().skip(1))? else {
        return Ok(());
    };
    let source = options
        .source
        .as_deref()
        .map(options::load_source)
        .transpose()?;
    let server = options.port.map(events::EventServer::start).transpose()?;
    if let Some(server) = &server {
        eprintln!(
            "Listening for work.message events at http://127.0.0.1:{}/v1/events",
            server.port()
        );
    }
    let mut app = App {
        inputs: Some(Inputs {
            source,
            server,
            wireframe: options.wireframe,
        }),
        ..Default::default()
    };
    EventLoop::new()?.run_app(&mut app)?;
    app.error.map_or(Ok(()), Err)
}
