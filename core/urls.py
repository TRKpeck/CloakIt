from django.contrib import admin
from django.urls import path
from django.views.generic import TemplateView

urlpatterns = [
    path('admin/', admin.site.urls),
    path('', TemplateView.as_view(template_name="app.html"), name='home'),
    
    # Serves the service worker directly from the root domain so it can cache properly
    path('service-worker.js', TemplateView.as_view(
        template_name="service-worker.js", 
        content_type='application/javascript'
    ), name='sw'),
]