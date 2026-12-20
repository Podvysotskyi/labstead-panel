use laravel::http::{Next, middleware};
use laravel::prelude::*;

use crate::http::handlers::setup;
use crate::models::User;

#[middleware]
pub async fn ensure_setup_complete(request: Request, next: Next) -> laravel::Result<Response> {
    if request.user::<User>().await?.is_none() && !User::query().exists().await? {
        return Ok(redirect!(setup::create).into_response());
    }

    Ok(next.run(request).await)
}
