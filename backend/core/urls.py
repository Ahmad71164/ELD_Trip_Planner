from django.urls import path, include
from django.http import JsonResponse

def root_api_view(request):
    return JsonResponse({
        "status": "online",
        "service": "ELD Trip Planner Backend API",
        "api_endpoint": "http://localhost:8000/api/plan-trip/",
        "frontend_ui": "http://localhost:5174/",
        "documentation": "Send POST request to /api/plan-trip/ to calculate trip routes & HOS daily logs."
    })

urlpatterns = [
    path("", root_api_view),
    path("api/", include("trip.urls")),
]
