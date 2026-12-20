use crate::protocol::StreamChannel;
use laravel::event::Event;
use laravel::str::Uuid;

#[derive(Event)]
#[event(broadcast(private = "servers.{server_id}.streams.{stream_id}", immediately))]
pub struct StreamChunkReceived {
    pub server_id: Uuid,
    pub stream_id: String,
    pub channel: StreamChannel,
    pub data: String,
}

#[derive(Event)]
#[event(broadcast(private = "servers.{server_id}.streams.{stream_id}", immediately))]
pub struct StreamClosed {
    pub server_id: Uuid,
    pub stream_id: String,
    pub exit_code: Option<i32>,
    pub error: Option<String>,
}
