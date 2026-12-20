use laravel::broadcast::Channels;
use laravel::prelude::*;

use crate::models::{Server, User};

pub fn routes(channel: &mut Channels) {
    channel.private("fleet", fleet_channel);
    channel.private("servers.{server}.streams.{stream_id}", server_stream_channel);
}

async fn fleet_channel(_user: Authenticated<User>) -> bool {
    true
}

async fn server_stream_channel(_server: Server, _user: Authenticated<User>) -> bool {
    true
}
