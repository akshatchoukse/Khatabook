from django.urls import path

from apps.transactions import views

urlpatterns = [
    path("", views.transactions),
    path("<str:transaction_id>/reverse/", views.reverse),
]
