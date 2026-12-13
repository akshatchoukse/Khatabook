from django.urls import path

from apps.reminders import views

urlpatterns = [path("eligible/", views.eligible)]
