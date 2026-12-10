mod renderer;

use std::{error::Error, sync::Arc, time::Instant};
use winit::{
    application::ApplicationHandler,
    dpi::LogicalSize,
    event::{ElementState, KeyEvent, WindowEvent},
    event_loop::{ActiveEventLoop, EventLoop},
    keyboard::{Key, NamedKey},
    window::{Window, WindowId},
};

type AppError = Box<dyn Error>;

struct Reactor {
    window: Arc<Window>,
    renderer: renderer::Renderer,
    last_frame: Instant,
    time: f32,
    impulse: f32,
    occluded: bool,
}

impl Reactor {
    fn open(event_loop: &ActiveEventLoop) -> Result<Self, AppError> {
        let attributes = Window::default_attributes()
            .with_title("Plasma Reactor · DEV/OS")
            .with_inner_size(LogicalSize::new(980.0, 660.0));
        let window = Arc::new(event_loop.create_window(attributes)?);
        let renderer = futures_lite::future::block_on(renderer::Renderer::new(window.clone()))?;
        Ok(Self {
            window,
            renderer,
            last_frame: Instant::now(),
            time: 0.0,
            impulse: 0.0,
            occluded: false,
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
        self.renderer.draw(self.time, dt, self.impulse)?;
        self.impulse *= (-2.2 * dt).exp();
        self.request_frame();
        Ok(())
    }
}

#[derive(Default)]
struct App {
    reactor: Option<Reactor>,
    error: Option<AppError>,
}

impl ApplicationHandler for App {
    fn resumed(&mut self, event_loop: &ActiveEventLoop) {
        if self.reactor.is_some() {
            return;
        }
        match Reactor::open(event_loop) {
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
                        state: ElementState::Pressed,
                        repeat: false,
                        ..
                    },
                ..
            } => match logical_key {
                Key::Named(NamedKey::Escape) => event_loop.exit(),
                Key::Named(NamedKey::Space) => reactor.impulse = 1.0,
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
    let mut app = App::default();
    EventLoop::new()?.run_app(&mut app)?;
    app.error.map_or(Ok(()), Err)
}
