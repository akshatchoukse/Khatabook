"""Versioned API routes."""
from django.urls import include, path

from apps.messages.urls import log_urls, session_urls, template_urls
from apps.settings import views as settings_views

urlpatterns = [
    path("auth/", include("apps.authentication.urls")),
    path("business/", settings_views.business),
    path("settings/", settings_views.app_settings),
    path("customers/", include("apps.customers.urls")),
    path("transactions/", include("apps.transactions.urls")),
    path("ledger/", include("apps.ledger.urls")),
    path("dashboard/", include("apps.dashboard.urls")),
    path("reminders/", include("apps.reminders.urls")),
    path("templates/", include(template_urls)),
    path("message-sessions/", include(session_urls)),
    path("message-logs/", include(log_urls)),
]
