from django.urls import path
from .views import (
    get_divisions, get_districts, get_tehsils, 
    get_departments_list, search_hospitals, login_user,
    get_staff_dashboard, register_patient, discharge_patient, update_status,
    get_hospital_status, predict_triage, call_next_token, get_current_token,
    get_rush_prediction, get_admin_stats,
    get_patient_history, get_audit_logs, export_monthly_report, get_livekit_token
)

urlpatterns = [
    path('divisions/', get_divisions, name='divisions'),
    path('districts/', get_districts, name='districts'),
    path('tehsils/', get_tehsils, name='tehsils'),
    path('departments/', get_departments_list, name='departments-list'),
    path('search/', search_hospitals, name='search-hospitals'),
    path('login/', login_user, name='login'),
    
    # LiveKit Token Route
    path('livekit-token/', get_livekit_token, name='livekit-token'),
    
    # Staff Dashboard Endpoints
    path('staff-dashboard/', get_staff_dashboard, name='staff-dashboard'),
    path('register-patient/', register_patient, name='register-patient'),
    path('discharge-patient/', discharge_patient, name='discharge-patient'),
    path('update-status/', update_status, name='update-status'),
    path('status/<int:hospital_id>/<int:dept_type_id>/', get_hospital_status, name='hospital-status'),
    path('triage/', predict_triage, name='predict-triage'),
    path('call-next-token/', call_next_token, name='call-next-token'),
    path('current-token/<int:hospital_id>/<int:dept_type_id>/', get_current_token, name='current-token'),
    path('rush-prediction/<int:hospital_id>/<int:dept_type_id>/', get_rush_prediction, name='rush-prediction'),
    path('admin-stats/', get_admin_stats, name='admin-stats'),
    
    # Mega Update
    path('patient-history/<str:cnic>/', get_patient_history, name='patient-history'),
    path('audit-logs/', get_audit_logs, name='audit-logs'),
    path('monthly-report/', export_monthly_report, name='monthly-report'),
]
