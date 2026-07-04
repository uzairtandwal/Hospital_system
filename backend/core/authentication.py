from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework.exceptions import AuthenticationFailed
from .models import StaffProfile

class CustomJWTAuthentication(JWTAuthentication):
    def get_user(self, validated_token):
        try:
            user_id = validated_token.get('user_id')
            user = StaffProfile.objects.get(id=user_id)
            # Add is_authenticated attribute so DRF permissions work
            user.is_authenticated = True
            return user
        except StaffProfile.DoesNotExist:
            raise AuthenticationFailed('User not found', code='user_not_found')
