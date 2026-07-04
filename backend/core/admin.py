from django.contrib import admin
from .models import (
    Division, District, Tehsil, 
    Hospital, DepartmentType, HospitalDepartment, Patient, StaffProfile, Users
)

# Basic Tables Registration
admin.site.register(Users)
admin.site.register(Division)
admin.site.register(District)
admin.site.register(Tehsil)
admin.site.register(DepartmentType)

# Customized Admin Registration
@admin.register(Hospital)
class HospitalAdmin(admin.ModelAdmin):
    list_display = ('name', 'tehsil', 'phone', 'emergency_available', 'total_beds')
    list_filter = ('emergency_available',)

@admin.register(HospitalDepartment)
class HospitalDepartmentAdmin(admin.ModelAdmin):
    list_display = ('hospital', 'department', 'status', 'current_patients', 'wait_time')
    list_filter = ('status', 'department')

@admin.register(Patient)
class PatientAdmin(admin.ModelAdmin):
    list_display = ('name', 'age', 'gender', 'status', 'entry_time')
    list_filter = ('status',)

@admin.register(StaffProfile)
class StaffProfileAdmin(admin.ModelAdmin):
    list_display = ('name', 'email', 'hospital', 'role')