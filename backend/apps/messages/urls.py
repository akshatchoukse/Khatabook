from django.urls import path

from apps.messages import sessions, templates_views

template_urls = [
    path("", templates_views.templates),
    path("preview/", templates_views.preview),
    path("<str:template_id>/", templates_views.template_detail),
    path("<str:template_id>/set-default/", templates_views.set_default),
]

session_urls = [
    path("", sessions.sessions),
    path("active/", sessions.active_session),
    path("<str:session_id>/", sessions.session_detail),
    path("<str:session_id>/pause/", sessions.pause),
    path("<str:session_id>/resume/", sessions.resume),
    path("<str:session_id>/stop/", sessions.stop),
]

log_urls = [path("<str:log_id>/", sessions.update_log)]
