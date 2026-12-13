from django.urls import path

from apps.customers import views

urlpatterns = [
    path("", views.customers),
    path("<str:customer_id>/", views.customer_detail),
    path("<str:customer_id>/archive/", views.archive),
    path("<str:customer_id>/restore/", views.restore),
]
