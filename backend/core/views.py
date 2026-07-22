from rest_framework import viewsets, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, AllowAny
from .models import (
    Division, District, Tehsil, Hospital, 
    HospitalDepartment, DepartmentType, Patient, StaffProfile, Doctor, PatientToken
)
from django.db.models import Q
from datetime import datetime
from django.utils import timezone # Timezone fix ke liye
import sys
import os

# Import AI model
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
try:
    from ai_model import predict_wait_time_ai
except ImportError:
    def predict_wait_time_ai(patients, hour):
        return patients * 5 

@api_view(['GET'])
@permission_classes([AllowAny])
def get_divisions(request):
    divisions = Division.objects.all().values('id', 'name')
    return Response(list(divisions))

@api_view(['GET'])
@permission_classes([AllowAny])
def get_districts(request):
    division_id = request.GET.get('division_id')
    districts = District.objects.filter(division_id=division_id).values('id', 'name')
    return Response(list(districts))

@api_view(['GET'])
@permission_classes([AllowAny])
def get_tehsils(request):
    district_id = request.GET.get('district_id')
    tehsils = Tehsil.objects.filter(district_id=district_id).values('id', 'name')
    return Response(list(tehsils))

@api_view(['GET'])
@permission_classes([AllowAny])
def get_departments_list(request):
    depts = DepartmentType.objects.all().values('id', 'name', 'icon')
    return Response(list(depts))

@api_view(['GET'])
@permission_classes([AllowAny])
def search_hospitals(request):
    division_id = request.GET.get('division', '')
    district_id = request.GET.get('district', '')
    tehsil_id = request.GET.get('tehsil', '')
    department_id = request.GET.get('department', '')
    queryset = Hospital.objects.all()
    if tehsil_id:
        queryset = queryset.filter(tehsil_id=tehsil_id)
    elif district_id:
        queryset = queryset.filter(tehsil__district_id=district_id)
    elif division_id:
        queryset = queryset.filter(tehsil__district__division_id=division_id)
    
    results = []
    for h in queryset:
        h_dept = HospitalDepartment.objects.filter(hospital=h, department_id=department_id).first()
        if h_dept:
            today = timezone.localdate()
            last_served = PatientToken.objects.filter(
                hospital_department=h_dept, status='Served', created_at__date=today
            ).order_by('-token_number').first()
            last_issued = PatientToken.objects.filter(
                hospital_department=h_dept, created_at__date=today
            ).order_by('-token_number').first()
            
            # Serialize doctors for this department
            doctors_qs = Doctor.objects.filter(hospital_department=h_dept)
            doctors_data = []
            for doc in doctors_qs:
                doctors_data.append({
                    'id': doc.id,
                    'name': doc.name,
                    'specialty': doc.specialty,
                    'start_time': doc.start_time.strftime('%H:%M') if doc.start_time else '',
                    'end_time': doc.end_time.strftime('%H:%M') if doc.end_time else '',
                    'days': doc.days,
                    'is_available': doc.is_currently_available
                })
            
            results.append({
                'id': h.id, 'name': h.name, 'address': h.address, 'phone': h.phone,
                'tehsil': h.tehsil.name if h.tehsil else '',
                'district': h.tehsil.district.name if h.tehsil and h.tehsil.district else '',
                'status': h_dept.status, 
                'wait_time': predict_wait_time_ai(h_dept.current_patients, timezone.localtime(timezone.now()).hour),
                'current_patients': h_dept.current_patients, 'doctors_available': h_dept.doctors_available,
                'total_capacity': h_dept.total_capacity,
                'current_serving': last_served.token_number if last_served else 0,
                'last_issued': last_issued.token_number if last_issued else 0,
                'doctors': doctors_data
            })
    return Response(results)

from rest_framework_simplejwt.tokens import RefreshToken

@api_view(['POST'])
def login_user(request):
    email = request.data.get('email')
    password = request.data.get('password')
    staff = StaffProfile.objects.filter(email=email, password=password).first()
    if staff:
        refresh = RefreshToken()
        refresh['user_id'] = staff.id
        refresh['role'] = staff.role
        refresh['name'] = staff.name
        
        return Response({
            'success': True,
            'access': str(refresh.access_token),
            'refresh': str(refresh),
            'user': {
                'id': staff.id, 'name': staff.name, 'role': staff.role,
                'hospital_id': staff.hospital_id, 'department_id': staff.department_id,
                'hospital_name': staff.hospital.name if staff.hospital else '',
            }
        })
    return Response({'success': False, 'message': 'Invalid credentials'}, status=401)

# ─── STAFF DASHBOARD (FIXED TIME) ─────────────────────────
@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_staff_dashboard(request):
    hospital_id = request.GET.get('hospital_id')
    dept_type_id = request.GET.get('department_id')
    
    try:
        dept = HospitalDepartment.objects.get(hospital_id=hospital_id, department_id=dept_type_id)
        recent_patients = Patient.objects.filter(department=dept).order_by('-entry_time')[:10]
        
        patient_data = []
        for p in recent_patients:
            patient_data.append({
                'id': p.id,
                'name': p.name,
                'age': p.age,
                'gender': p.gender,
                'status': p.status,
                # FIX: localtime use kiya hai Pakistan time ke liye
                'entry_time': timezone.localtime(p.entry_time).strftime("%I:%M %p")
            })
            
        return Response({
            'hospital_name': dept.hospital.name,
            'department_name': dept.department.name,
            'status': dept.status,
            'patient_count': dept.current_patients,
            'total_capacity': dept.total_capacity,
            'wait_time': dept.wait_time,
            'recent_patients': patient_data
        })
    except HospitalDepartment.DoesNotExist:
        return Response({'error': 'Department not found'}, status=404)

@api_view(['GET'])
@permission_classes([AllowAny])
def get_hospital_status(request, hospital_id, dept_type_id):
    try:
        dept = HospitalDepartment.objects.get(hospital_id=hospital_id, department_id=dept_type_id)
        
        today = timezone.localdate()
        last_served = PatientToken.objects.filter(
            hospital_department=dept, status='Served', created_at__date=today
        ).order_by('-token_number').first()
        last_issued = PatientToken.objects.filter(
            hospital_department=dept, created_at__date=today
        ).order_by('-token_number').first()
        
        # Serialize doctors for this department
        doctors_qs = Doctor.objects.filter(hospital_department=dept)
        doctors_data = []
        for doc in doctors_qs:
            doctors_data.append({
                'id': doc.id,
                'name': doc.name,
                'specialty': doc.specialty,
                'start_time': doc.start_time.strftime('%H:%M') if doc.start_time else '',
                'end_time': doc.end_time.strftime('%H:%M') if doc.end_time else '',
                'days': doc.days,
                'is_available': doc.is_currently_available
            })
        
        return Response({
            'status': dept.status,
            'current_patients': dept.current_patients,
            'wait_time': dept.wait_time,
            'total_capacity': dept.total_capacity,
            'current_serving': last_served.token_number if last_served else 0,
            'last_issued': last_issued.token_number if last_issued else 0,
            'doctors': doctors_data
        })
    except HospitalDepartment.DoesNotExist:
        return Response({'error': 'Not found'}, status=404)

from .ai_brain import get_smart_response

@api_view(['POST'])
@permission_classes([AllowAny])
def predict_triage(request):
    symptoms = request.data.get('symptoms', '')
    history = request.data.get('history', [])
    if not symptoms:
        return Response({'error': 'Symptoms required'}, status=400)
        
    response_data = get_smart_response(symptoms, history)
    return Response(response_data)

# ─── REGISTER PATIENT ─────────────────────────────────────
@api_view(['POST'])
@permission_classes([IsAuthenticated])
def register_patient(request):
    try:
        hospital_id = request.data.get('hospital_id')
        dept_type_id = request.data.get('department_id')
        name = request.data.get('name')
        age = request.data.get('age')
        gender = request.data.get('gender')
        patient_tehsil_id = request.data.get('tehsil_id')

        cnic = request.data.get('cnic')
        blood_pressure = request.data.get('blood_pressure')
        temperature = request.data.get('temperature') or None
        pulse = request.data.get('pulse') or None
        is_priority = str(request.data.get('is_priority', 'false')).lower() == 'true'

        dept = HospitalDepartment.objects.get(hospital_id=hospital_id, department_id=dept_type_id)
        
        # Check if same CNIC is already admitted today to avoid duplicates
        today = timezone.localdate()
        if cnic and Patient.objects.filter(cnic=cnic, department=dept, status='Admitted', entry_time__date=today).exists():
            return Response({'success': False, 'error': 'Patient with this CNIC is already admitted here today.'}, status=400)

        patient = Patient.objects.create(
            name=name, age=age, gender=gender, 
            department=dept, tehsil_id=patient_tehsil_id, status='Admitted',
            cnic=cnic, blood_pressure=blood_pressure, temperature=temperature,
            pulse=pulse, is_priority=is_priority
        )
        
        # --- Generate Patient Token ---
        last_token = PatientToken.objects.filter(
            hospital_department=dept, created_at__date=today
        ).order_by('-token_number').first()
        
        # Priority logic: prefix or cheapest use is_priority
        token_num = (last_token.token_number + 1) if last_token else 1
        
        new_token = PatientToken.objects.create(
            hospital_department=dept,
            patient_name=name,
            token_number=token_num,
            status='Waiting',
            is_priority=is_priority
        )
        # ------------------------------
        
        # Create Billing Receipt
        from .models import BillingReceipt, AdminAuditLog
        BillingReceipt.objects.create(
            patient_token=new_token,
            consultation_fee=500, # Fixed fee for now
            doctor_name=f"Duty Doctor ({dept.department.name})"
        )
        
        # Audit Log
        staff_name = request.user.name if hasattr(request.user, 'name') else 'Staff'
        AdminAuditLog.objects.create(
            staff_name=staff_name,
            action_type='TOKEN_ISSUE',
            description=f"Issued token #{token_num} to {name} (CNIC: {cnic}). Priority: {is_priority}"
        )
        
        dept.current_patients += 1
        
        # Step 3 logic: Wait time = (current_patients / doctors_count) * 15
        doctors = dept.doctors_available if dept.doctors_available > 0 else 1
        base_wait = (dept.current_patients / doctors) * 15
        
        if dept.total_capacity > 0 and dept.current_patients >= dept.total_capacity:
            dept.wait_time = int(base_wait + 120)  # Wait for bed to empty + massive delay
        else:
            dept.wait_time = int(base_wait)
        
        if dept.total_capacity > 0:
            occupancy = (dept.current_patients / dept.total_capacity) * 100
            if occupancy >= 80: dept.status = 'full'
            elif occupancy >= 50: dept.status = 'busy'
            else: dept.status = 'available'
            
        dept.save()
        return Response({'success': True, 'message': 'Patient registered successfully!'})
    except Exception as e:
        return Response({'success': False, 'error': str(e)}, status=400)

# ─── DISCHARGE PATIENT ────────────────────────────────────
@api_view(['POST'])
@permission_classes([IsAuthenticated])
def discharge_patient(request):
    patient_id = request.data.get('patient_id')
    try:
        patient = Patient.objects.get(id=patient_id)
        patient.status = 'Discharged'
        patient.save()
        
        dept = patient.department
        if dept.current_patients > 0:
            dept.current_patients -= 1
        
        # Step 3 logic: Wait time = (current_patients / doctors_count) * 15
        doctors = dept.doctors_available if dept.doctors_available > 0 else 1
        base_wait = (dept.current_patients / doctors) * 15
        
        if dept.total_capacity > 0 and dept.current_patients >= dept.total_capacity:
            dept.wait_time = int(base_wait + 120)
        else:
            dept.wait_time = int(base_wait)
        
        if dept.total_capacity > 0:
            occupancy = (dept.current_patients / dept.total_capacity) * 100
            if occupancy >= 80: dept.status = 'full'
            elif occupancy >= 50: dept.status = 'busy'
            else: dept.status = 'available'
            
        dept.save()
        return Response({'success': True})
    except Patient.DoesNotExist:
        return Response({'error': 'Patient not found'}, status=404)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def update_status(request):
    hospital_id = request.data.get('hospital_id')
    dept_type_id = request.data.get('department_id')
    new_status = request.data.get('status')
    try:
        dept = HospitalDepartment.objects.get(hospital_id=hospital_id, department_id=dept_type_id)
        dept.status = new_status
        dept.save()
        return Response({'success': True})
    except:
        return Response({'error': 'Failed to update'}, status=400)

from .models import PatientToken

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def call_next_token(request):
    hospital_id = request.data.get('hospital_id')
    dept_type_id = request.data.get('department_id')
    try:
        from .models import AdminAuditLog
        dept = HospitalDepartment.objects.get(hospital_id=hospital_id, department_id=dept_type_id)
        today = timezone.localdate()
        
        # Priority tokens first, then normal tokens
        waiting_tokens = list(PatientToken.objects.filter(
            hospital_department=dept, status='Waiting', created_at__date=today
        ).order_by('-is_priority', 'token_number'))
        
        if waiting_tokens:
            next_token = waiting_tokens[0]
            next_token.status = 'Served'
            next_token.save()
            
            # Simulated Notification Logic: Check if there is someone 3 places away
            notify_info = None
            if len(waiting_tokens) > 3:
                # The person who is now 3 places away was at index 3 in the original list
                target_token = waiting_tokens[3]
                notify_info = {
                    'token_number': target_token.token_number,
                    'patient_name': target_token.patient_name,
                    'is_priority': target_token.is_priority,
                    'message': f"Aapka token #{target_token.token_number} 3 numbers baad hai. Hospital mein aa jayein."
                }
            
            # Audit Log
            staff_name = request.user.name if hasattr(request.user, 'name') else 'Staff'
            AdminAuditLog.objects.create(
                staff_name=staff_name,
                action_type='CALL_TOKEN',
                description=f"Called token #{next_token.token_number} for {next_token.patient_name}"
            )

            return Response({
                'success': True, 
                'called_token': next_token.token_number, 
                'patient': next_token.patient_name,
                'is_priority': next_token.is_priority,
                'notification': notify_info
            })
        else:
            return Response({'success': False, 'message': 'No waiting patients'})
    except Exception as e:
        return Response({'success': False, 'error': str(e)}, status=400)

@api_view(['GET'])
@permission_classes([AllowAny])
def get_current_token(request, hospital_id, dept_type_id):
    try:
        dept = HospitalDepartment.objects.get(hospital_id=hospital_id, department_id=dept_type_id)
        today = timezone.localdate()
        
        last_served = PatientToken.objects.filter(
            hospital_department=dept, status='Served', created_at__date=today
        ).order_by('-token_number').first()
        
        last_issued = PatientToken.objects.filter(
            hospital_department=dept, created_at__date=today
        ).order_by('-token_number').first()
        
        return Response({
            'current_serving': last_served.token_number if last_served else 0,
            'last_issued': last_issued.token_number if last_issued else 0
        })
    except Exception:
        return Response({'error': 'Not found'}, status=404)

@api_view(['GET'])
@permission_classes([AllowAny])
def get_rush_prediction(request, hospital_id, dept_type_id):
    import random
    
    # Generate realistic daily curve (0-23 hours)
    daily_data = []
    for h in range(24):
        if 9 <= h <= 14: daily_data.append(random.randint(30, 50)) # Morning peak
        elif 18 <= h <= 21: daily_data.append(random.randint(20, 40)) # Evening peak
        elif 0 <= h <= 6: daily_data.append(random.randint(1, 5)) # Night low
        else: daily_data.append(random.randint(10, 20)) # Normal
        
    # Generate realistic weekly curve (0=Mon, 6=Sun)
    weekly_data = [
        random.randint(40, 60), # Monday (Usually busy)
        random.randint(35, 50), # Tuesday
        random.randint(30, 45), # Wednesday
        random.randint(30, 45), # Thursday
        random.randint(45, 70), # Friday
        random.randint(20, 35), # Saturday
        random.randint(10, 20), # Sunday
    ]
    
    return Response({
        'success': True, 
        'daily': daily_data,
        'weekly': weekly_data
    })

@api_view(['GET'])
def get_admin_stats(request):
    try:
        from django.db.models import Avg
        from .models import Hospital, Patient, HospitalDepartment
        
        total_hospitals = Hospital.objects.count()
        total_patients = Patient.objects.filter(status='Admitted').count()
        
        avg_wait = HospitalDepartment.objects.aggregate(Avg('wait_time'))['wait_time__avg'] or 0
        
        busiest = HospitalDepartment.objects.order_by('-current_patients')[:5]
        busiest_data = [{
            'hospital': b.hospital.name,
            'department': b.department.name if hasattr(b, 'department') and b.department else "General",
            'patients': b.current_patients,
            'capacity': b.total_capacity,
            'status': b.status
        } for b in busiest]
        
        return Response({
            'success': True,
            'total_hospitals': total_hospitals,
            'active_patients': total_patients,
            'average_wait_time': round(avg_wait, 1),
            'busiest_hospitals': busiest_data
        })
    except Exception as e:
        return Response({'success': False, 'error': str(e)}, status=400)

# ─── MEGA UPDATE NEW APIs ──────────────────────────────────
@api_view(['GET'])
def get_patient_history(request, cnic):
    patients = Patient.objects.filter(cnic=cnic).order_by('-entry_time')
    if not patients.exists():
        return Response({'success': False, 'message': 'No history found for this CNIC.'}, status=404)
        
    history = []
    for p in patients:
        receipt_data = None
        try:
            token = PatientToken.objects.filter(hospital_department=p.department, patient_name=p.name, created_at__date=p.entry_time.date()).first()
            if token and hasattr(token, 'receipt'):
                receipt_data = {
                    'fee': token.receipt.consultation_fee,
                    'doctor_name': token.receipt.doctor_name,
                    'issued_at': token.receipt.issued_at
                }
        except Exception:
            pass
            
        history.append({
            'hospital': p.department.hospital.name,
            'department': p.department.department.name,
            'date': p.entry_time.strftime("%Y-%m-%d %I:%M %p"),
            'status': p.status,
            'vitals': {
                'bp': p.blood_pressure,
                'temp': p.temperature,
                'pulse': p.pulse
            },
            'receipt': receipt_data
        })
        
    return Response({'success': True, 'patient_name': patients.first().name, 'history': history})

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_audit_logs(request):
    from .models import AdminAuditLog
    logs = AdminAuditLog.objects.all().order_by('-timestamp')[:50]
    data = [{
        'staff_name': l.staff_name,
        'action': l.action_type,
        'description': l.description,
        'time': l.timestamp.strftime("%Y-%m-%d %I:%M %p")
    } for l in logs]
    return Response({'success': True, 'logs': data})

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def export_monthly_report(request):
    from django.db.models import Count, Avg
    from .models import Patient, HospitalDepartment
    
    total_patients = Patient.objects.count()
    busiest_depts = Patient.objects.values('department__department__name').annotate(count=Count('id')).order_by('-count')[:5]
    avg_wait = HospitalDepartment.objects.aggregate(Avg('wait_time'))['wait_time__avg'] or 0
    
    return Response({
        'success': True,
        'report': {
            'total_patients': total_patients,
            'busiest_departments': list(busiest_depts),
            'average_wait_time': round(avg_wait, 1)
        }
    })

import jwt
import time
import os

@api_view(['GET'])
@permission_classes([AllowAny])
def get_livekit_token(request):
    # Base directory for the backend project
    backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    
    env_paths = [
        os.path.join(backend_dir, '.env'),
        'C:/voice/.env',
        'C:/voice.env',
        'C:\\voice\\.env',
        'C:\\voice.env'
    ]
    
    api_key = None
    api_secret = None
    lk_url = None
    
    for path in env_paths:
        if os.path.exists(path):
            try:
                with open(path, 'r') as f:
                    for line in f:
                        line = line.strip()
                        if line and not line.startswith('#'):
                            parts = line.split('=', 1)
                            if len(parts) == 2:
                                k, v = parts[0].strip(), parts[1].strip()
                                if k == 'LIVEKIT_API_KEY':
                                    api_key = v
                                elif k == 'LIVEKIT_API_SECRET':
                                    api_secret = v
                                elif k == 'LIVEKIT_URL':
                                    lk_url = v
                if api_key and api_secret and lk_url:
                    break
            except Exception as e:
                print(f"Error reading path {path}: {e}")
                
    if not api_key or not api_secret or not lk_url:
        return Response({
            'success': False,
            'error': 'LiveKit credentials not found in C:\\voice\\.env or C:\\voice.env'
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
        
    room_name = f"hospital-room-{int(time.time())}"
    identity = f"patient-{int(time.time())}"
    
    payload = {
        "exp": int(time.time()) + 3600,
        "iss": api_key,
        "sub": identity,
        "nbf": int(time.time()) - 10,
        "video": {
            "room": room_name,
            "roomJoin": True,
            "canPublish": True,
            "canSubscribe": True,
            "canPublishData": True,
        },
        "roomConfig": {
            "agents": [
                {
                    "agentName": "hospital-agent"
                }
            ]
        }
    }
    
    try:
        token = jwt.encode(payload, api_secret, algorithm="HS256")
        if isinstance(token, bytes):
            token = token.decode('utf-8')
            
        return Response({
            'token': token,
            'url': lk_url
        })
    except Exception as e:
        return Response({
            'success': False,
            'error': f'Failed to encode JWT: {str(e)}'
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

