from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from api.utils import json_response


@csrf_exempt
@require_http_methods(["GET"])
def healthz(request):
    return json_response({"status": "ok"})
