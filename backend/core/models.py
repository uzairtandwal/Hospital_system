from django.db import models
from django.contrib.auth.models import User
from django.utils import timezone


# --- 2. Division Table ---
class Division(models.Model):
    name = models.CharField(max_length=100)
    province_id = models.IntegerField(null=True, blank=True)
    class Meta:
        db_table = 'division'
        managed = False
    def __str__(self): return self.name

# --- 3. District Table ---
class District(models.Model):
    name = models.CharField(max_length=100)
    division = models.ForeignKey(Division, on_delete=models.CASCADE, db_column='division_id')
    class Meta:
        db_table = 'district'
        managed = False
    def __str__(self): return self.name

# --- 4. Tehsil Table ---
class Tehsil(models.Model):
    name = models.CharField(max_length=100)
    district = models.ForeignKey(District, on_delete=models.CASCADE, db_column='district_id')
    class Meta:
        db_table = 'tehsil'
        managed = False
    def __str__(self): return self.name

# --- 5. Hospital Table ---
class Hospital(models.Model):
    name = models.CharField(max_length=200)
    address = models.TextField(null=True, blank=True)
    tehsil = models.ForeignKey(Tehsil, on_delete=models.SET_NULL, null=True, blank=True, db_column='tehsil_id')
    phone = models.CharField(max_length=20, null=True, blank=True)
    emergency_available = models.BooleanField(default=True)
    total_beds = models.IntegerField(default=100)
    class Meta:
        db_table = 'hospital'
        managed = False
    def __str__(self): return self.name

# --- 6. Department Type (Table name: department) ---
class DepartmentType(models.Model):
    name = models.CharField(max_length=100)
    icon = models.CharField(max_length=10, null=True, blank=True)
    class Meta:
        db_table = 'department'
        managed = False
    def __str__(self): return self.name

# --- 7. Hospital Department (Linking Table: hospital_department) ---
class HospitalDepartment(models.Model):
    hospital = models.ForeignKey(Hospital, on_delete=models.CASCADE, db_column='hospital_id', related_name='hospital_departments')
    department = models.ForeignKey(DepartmentType, on_delete=models.CASCADE, db_column='department_id')
    total_capacity = models.IntegerField(default=20)
    current_patients = models.IntegerField(default=0)
    doctors_available = models.IntegerField(default=1)
    status = models.CharField(max_length=20, default='available')
    wait_time = models.IntegerField(default=0)
    doctor_schedule = models.TextField(null=True, blank=True)
    class Meta:
        db_table = 'hospital_department'
        managed = False
    def __str__(self): return f"{self.hospital.name} - {self.department.name}"

# --- 8. Patient Table (Connected to HospitalDepartment) ---
class Patient(models.Model):
    name = models.CharField(max_length=255)
    age = models.IntegerField()
    gender = models.CharField(max_length=10)
    entry_time = models.DateTimeField(auto_now_add=True)
    status = models.CharField(max_length=20, default='Admitted')
    
    # NEW FIELDS FOR MEGA UPDATE
    cnic = models.CharField(max_length=15, null=True, blank=True)
    blood_pressure = models.CharField(max_length=20, null=True, blank=True)
    temperature = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    pulse = models.IntegerField(null=True, blank=True)
    is_priority = models.BooleanField(default=False)
    
    # CRITICAL FIX: Yahan HospitalDepartment use karein jo ke 'hospital_department' table hai
    department = models.ForeignKey(HospitalDepartment, on_delete=models.CASCADE, db_column='department_id')
    
    tehsil = models.ForeignKey(Tehsil, on_delete=models.SET_NULL, null=True, blank=True, db_column='tehsil_id')
    
    class Meta:
        db_table = 'core_patient'
        managed = False
    def __str__(self): return self.name

# --- 9. Staff Profile ---
class StaffProfile(models.Model):
    name = models.CharField(max_length=100)
    email = models.CharField(max_length=100, unique=True)
    password = models.CharField(max_length=200)
    hospital = models.ForeignKey(Hospital, on_delete=models.CASCADE, db_column='hospital_id', null=True, blank=True)
    department = models.ForeignKey(DepartmentType, on_delete=models.CASCADE, db_column='department_id', null=True, blank=True)
    role = models.CharField(max_length=20, default='staff')
    class Meta:
        db_table = 'staff'
        managed = False
    def __str__(self): return self.name

# --- 10. Users Table ---
class Users(models.Model):
    name = models.CharField(max_length=100, null=True, blank=True)
    email = models.CharField(max_length=100, null=True, blank=True)
    password = models.CharField(max_length=255, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, null=True, blank=True)
    class Meta:
        db_table = 'users'
        managed = False
    def __str__(self): return str(self.name)

class PatientToken(models.Model):
    hospital_department = models.ForeignKey(HospitalDepartment, on_delete=models.CASCADE, related_name='tokens')
    patient_name = models.CharField(max_length=100)
    token_number = models.IntegerField()
    status = models.CharField(max_length=20, default='Waiting') # Waiting, Served, Cancelled
    is_priority = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'patient_token'

    def __str__(self):
        return f"Token #{self.token_number} - {self.patient_name}"

class RushHistory(models.Model):
    hospital_department = models.ForeignKey(HospitalDepartment, on_delete=models.CASCADE, related_name='rush_data')
    hour_of_day = models.IntegerField() # 0 to 23
    average_patients = models.IntegerField(default=0)
    last_updated = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'rush_history'
        
    def __str__(self):
        return f"{self.hospital_department} - Hour: {self.hour_of_day} - Avg: {self.average_patients} "

class BillingReceipt(models.Model):
    patient_token = models.OneToOneField(PatientToken, on_delete=models.CASCADE, related_name='receipt')
    consultation_fee = models.IntegerField(default=0)
    doctor_name = models.CharField(max_length=100, null=True, blank=True)
    issued_at = models.DateTimeField(auto_now_add=True)
    
    class Meta:
        db_table = 'billing_receipt'

class AdminAuditLog(models.Model):
    staff_name = models.CharField(max_length=100)
    action_type = models.CharField(max_length=50) # 'TOKEN_ISSUE', 'STATUS_CHANGE', 'SCHEDULE_UPDATE'
    description = models.TextField()
    timestamp = models.DateTimeField(auto_now_add=True)
    
    class Meta:
        db_table = 'admin_audit_log'

class Doctor(models.Model):
    name = models.CharField(max_length=150)
    specialty = models.CharField(max_length=150)
    hospital_department = models.ForeignKey(HospitalDepartment, on_delete=models.CASCADE, related_name='doctors_list')
    start_time = models.TimeField()
    end_time = models.TimeField()
    days = models.CharField(max_length=100, default='Mon-Fri')
    is_available = models.BooleanField(default=True) # Manual override

    class Meta:
        db_table = 'core_doctor'

    def __str__(self):
        return f"{self.name} ({self.specialty})"

    @property
    def is_currently_available(self):
        if not self.is_available:
            return False
        try:
            local_now = timezone.localtime(timezone.now())
            current_day = local_now.strftime('%a') # Mon, Tue, etc.
            current_time = local_now.time()
            
            # Days parsing
            days_str = self.days.lower()
            day_match = False
            
            if 'daily' in days_str:
                day_match = True
            elif 'mon-fri' in days_str or 'monday-friday' in days_str:
                day_match = current_day in ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
            elif 'mon-sat' in days_str:
                day_match = current_day in ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
            elif 'sat-sun' in days_str or 'weekend' in days_str:
                day_match = current_day in ['Sat', 'Sun']
            else:
                # Custom day match
                day_names = {
                    'mon': 'Mon', 'tue': 'Tue', 'wed': 'Wed', 'thu': 'Thu', 'fri': 'Fri', 'sat': 'Sat', 'sun': 'Sun'
                }
                for kw, short in day_names.items():
                    if kw in days_str and current_day == short:
                        day_match = True
                        break
            
            if not day_match:
                return False
                
            # Time range check
            return self.start_time <= current_time <= self.end_time
        except Exception:
            return False