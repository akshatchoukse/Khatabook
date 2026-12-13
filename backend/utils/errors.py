from rest_framework.exceptions import APIException


class ApiError(APIException):
    status_code = 400
    default_code = "bad_request"

    def __init__(self, message: str, code: str = "bad_request", status: int = 400, details=None):
        self.status_code = status
        self.code = code
        self.details = details
        super().__init__(detail=message, code=code)
