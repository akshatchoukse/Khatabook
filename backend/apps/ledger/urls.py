from django.urls import path

from apps.ledger import views

urlpatterns = [path("<str:customer_id>/", views.ledger)]
