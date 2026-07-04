import React, { useState, useEffect, useCallback } from 'react';
import Navbar from '../components/Navbar';

const API = 'http://localhost:8000/api';

// Native Web Audio API Chime
const playChime = () => {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    
    // Safety volume limit
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.12, ctx.currentTime);
    masterGain.connect(ctx.destination);
    
    const playNote = (freq, startTime, duration) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime);
      
      gain.gain.setValueAtTime(0, startTime);
      gain.gain.linearRampToValueAtTime(1, startTime + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration - 0.05);
      
      osc.connect(gain);
      gain.connect(masterGain);
      
      osc.start(startTime);
      osc.stop(startTime + duration);
    };
    
    const now = ctx.currentTime;
    playNote(784.00, now, 0.4);       // G5
    playNote(1046.50, now + 0.25, 0.4); // C6
    playNote(1318.51, now + 0.5, 0.6);  // E6
  } catch (err) {
    console.error('Failed to play chime:', err);
  }
};

const getRoomAndDiseaseForDepartment = (deptName) => {
  const name = (deptName || '').toLowerCase();
  if (name.includes('cardiology') || name.includes('dil')) {
    return { room: '101', disease: 'Cardiology (Dil ke amraz)' };
  } else if (name.includes('orthopedics') || name.includes('orthopedic') || name.includes('haddi')) {
    return { room: '102', disease: 'Orthopedics (Haddi aur Jor)' };
  } else if (name.includes('dermatology') || name.includes('skin') || name.includes('jild')) {
    return { room: '103', disease: 'Dermatology (Jild ke amraz)' };
  } else if (name.includes('emergency') || name.includes('tashweesh') || name.includes('accident')) {
    return { room: '105', disease: 'Emergency Room' };
  } else if (name.includes('pediatric') || name.includes('bacha') || name.includes('child')) {
    return { room: '106', disease: 'Pediatric (Bachon ke amraz)' };
  } else if (name.includes('maternity') || name.includes('pregnant') || name.includes('aurat')) {
    return { room: '107', disease: 'Maternity (Zacha Bacha ward)' };
  } else {
    return { room: '104', disease: 'General OPD (Aam check-up)' };
  }
};

// Native Speech Synthesis Announcement
const announceToken = (tokenNumber, patientName, departmentName) => {
  try {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel(); // cancel any active speech
    
    const info = getRoomAndDiseaseForDepartment(departmentName);
    
    // 1. English Utterance
    const engText = `Attention please, Token number ${tokenNumber}, patient ${patientName || 'number ' + tokenNumber}. Please proceed to Room number ${info.room} for ${info.disease} checkup.`;
    const engUtterance = new SpeechSynthesisUtterance(engText);
    engUtterance.lang = 'en-US';
    engUtterance.rate = 0.85;
    
    const voices = window.speechSynthesis.getVoices();
    const enVoice = voices.find(v => v.lang.startsWith('en-US') || v.lang.startsWith('en-GB') || v.lang.startsWith('en'));
    if (enVoice) {
      engUtterance.voice = enVoice;
    }
    
    // 2. Urdu/Hindi Utterance (if Urdu/Hindi voice is supported natively)
    const urVoice = voices.find(v => v.lang.startsWith('ur') || v.lang.startsWith('hi'));
    let urUtterance = null;
    
    if (urVoice) {
      let urText = '';
      if (urVoice.lang.startsWith('ur')) {
        urText = `ٹوکن نمبر ${tokenNumber}، کمرہ نمبر ${info.room} में تشریف لائیں۔`;
      } else {
        urText = `टोकन नंबर ${tokenNumber}, कमरा नंबर ${info.room} में संपर्क करें।`;
      }
      urUtterance = new SpeechSynthesisUtterance(urText);
      urUtterance.voice = urVoice;
      urUtterance.lang = urVoice.lang;
      urUtterance.rate = 0.82;
    } else {
      // Fallback: Roman Urdu spoken by default/English voice, slightly slower for pronunciation clarity
      const fallbackText = `Token number ${tokenNumber}, Room number ${info.room} mein rabta karein.`;
      urUtterance = new SpeechSynthesisUtterance(fallbackText);
      urUtterance.rate = 0.78;
    }
    
    window.speechSynthesis.speak(engUtterance);
    if (urUtterance) {
      window.speechSynthesis.speak(urUtterance);
    }
  } catch (err) {
    console.error('Failed to announce token:', err);
  }
};

const StaffDashboard = () => {
  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('available');
  const [patientForm, setPatientForm] = useState({ name: '', age: '', gender: 'Male', cnic: '', bp: '', temp: '', pulse: '', priority: false });
  const [toast, setToast] = useState(null);
  
  const user = JSON.parse(localStorage.getItem('user') || '{}');

  const [tokenData, setTokenData] = useState({ current_serving: 0, last_issued: 0 });

  const showToast = (message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 4500);
  };

  const fetchTokenData = useCallback(async () => {
    if (!user.hospital_id || !user.department_id) return;
    try {
      const response = await fetch(`${API}/current-token/${user.hospital_id}/${user.department_id}/`);
      const data = await response.json();
      setTokenData(data);
    } catch (err) {
      console.error('Failed to fetch token data:', err);
    }
  }, [user.hospital_id, user.department_id]);

  const fetchDashboardData = useCallback(async () => {
    if (!user.hospital_id || !user.department_id) return;
    
    try {
      const response = await fetch(`${API}/staff-dashboard/?hospital_id=${user.hospital_id}&department_id=${user.department_id}`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('access')}` }
      });
      const data = await response.json();
      setDashboardData(data);
      setStatus(data.status);
    } catch (err) {
      console.error('Failed to fetch dashboard:', err);
    } finally {
      setLoading(false);
    }
  }, [user.hospital_id, user.department_id]);

  // Pre-load SpeechSynthesis voices on mount (crucial for Chrome)
  useEffect(() => {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.getVoices();
      const handleVoicesChanged = () => {
        window.speechSynthesis.getVoices();
      };
      window.speechSynthesis.addEventListener('voiceschanged', handleVoicesChanged);
      return () => {
        window.speechSynthesis.removeEventListener('voiceschanged', handleVoicesChanged);
      };
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
    fetchTokenData();
  }, [fetchDashboardData, fetchTokenData]);

  const handleCallNextToken = async () => {
    try {
      const response = await fetch(`${API}/call-next-token/`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('access')}`
        },
        body: JSON.stringify({
          hospital_id: user.hospital_id,
          department_id: user.department_id
        })
      });
      const data = await response.json();
      if (data.success) {
        showToast(`Token #${data.called_token} (${data.patient}) called!`, 'success');
        playChime();
        setTimeout(() => {
          announceToken(data.called_token, data.patient, dashboardData?.department_name || 'Department');
        }, 850);
        fetchTokenData();
      } else {
        showToast(data.message || 'Error calling token', 'error');
      }
    } catch (err) {
      showToast('Failed to call next token!', 'error');
    }
  };

  const handleStatusChange = async (newStatus) => {
    setStatus(newStatus);
    try {
      await fetch(`${API}/update-status/`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('access')}`
        },
        body: JSON.stringify({
          hospital_id: user.hospital_id,
          department_id: user.department_id,
          status: newStatus
        })
      });
      fetchDashboardData();
    } catch (err) {
      showToast('Status update failed!', 'error');
    }
  };

  const handlePatientSubmit = async (e) => {
    e.preventDefault();
    try {
      const response = await fetch(`${API}/register-patient/`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('access')}`
        },
        body: JSON.stringify({
          ...patientForm,
          blood_pressure: patientForm.bp,
          temperature: patientForm.temp,
          is_priority: patientForm.priority,
          hospital_id: user.hospital_id,
          department_id: user.department_id
        })
      });
      
      if (response.ok) {
        showToast(`Patient ${patientForm.name} registered successfully! A new Token has been issued.`, 'success');
        setPatientForm({ name: '', age: '', gender: 'Male', cnic: '', bp: '', temp: '', pulse: '', priority: false });
        fetchDashboardData();
        fetchTokenData();
      } else {
        const error = await response.json();
        showToast('Error: ' + (error.error || 'Failed to register patient'), 'error');
      }
    } catch (err) {
      showToast('Patient registration failed!', 'error');
    }
  };

  const handleDischarge = async (patientId) => {
    if (!window.confirm('Are you sure you want to discharge this patient?')) return;
    
    try {
      const response = await fetch(`${API}/discharge-patient/`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('access')}`
        },
        body: JSON.stringify({ patient_id: patientId })
      });
      
      if (response.ok) {
        showToast('Patient discharged successfully!', 'success');
        fetchDashboardData();
      } else {
        showToast('Discharge failed!', 'error');
      }
    } catch (err) {
      showToast('Discharge failed!', 'error');
    }
  };

  if (loading) return <div style={{ textAlign: 'center', marginTop: '50px', color: 'var(--text-primary)' }}>Loading Dashboard...</div>;
  if (!dashboardData) return <div style={{ textAlign: 'center', marginTop: '50px', color: 'var(--text-primary)' }}>Error: Dashboard data not found.</div>;

  return (
    <div style={styles.page}>
      <Navbar />
      <div style={{ textAlign: 'center', marginTop: '30px' }}>
        <h1 style={{ color: 'var(--text-primary)' }}>{dashboardData.hospital_name}</h1>
        <p style={{ color: 'var(--text-secondary)', fontWeight: 'bold' }}>{dashboardData.department_name} Management Panel</p>
      </div>

      <div style={styles.container}>
        {/* Left Column: Stats & Status */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
          
          <div style={{...styles.card, backgroundColor: 'var(--badge-bg)', border: '2px solid var(--primary-blue)'}}>
            <h2 style={{...styles.sectionTitle, borderBottom: 'none', marginBottom: '10px'}}>Live Token System</h2>
            <div style={{ display: 'flex', justifyContent: 'space-around', textAlign: 'center', marginBottom: '20px' }}>
              <div>
                <p style={styles.statLabel}>LAST ISSUED TOKEN</p>
                <h2 style={{...styles.statNum, fontSize: '24px', color: 'var(--text-secondary)'}}>#{tokenData.last_issued}</h2>
              </div>
              <div>
                <p style={styles.statLabel}>CURRENTLY SERVING</p>
                <h2 style={{...styles.statNum, fontSize: '36px', color: 'var(--primary-blue)'}}>#{tokenData.current_serving}</h2>
              </div>
            </div>
            <button style={{
              ...styles.button, 
              background: 'linear-gradient(135deg, #ff9800 0%, #f57c00 100%)', 
              fontSize: '16px', 
              padding: '15px',
              border: 'none',
              boxShadow: '0 4px 10px rgba(245, 124, 0, 0.3)',
              cursor: 'pointer',
              color: '#fff',
              fontWeight: 'bold'
            }} onClick={handleCallNextToken}>
              🔊 Call Next Patient
            </button>
          </div>

          <div style={styles.card}>
            <h2 style={styles.sectionTitle}>Department Live Status</h2>
            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', color: 'var(--text-primary)' }}>Current Mode</label>
              <select 
                style={{ 
                  ...styles.input, 
                  marginBottom: 0, 
                  backgroundColor: status === 'available' ? 'rgba(40, 167, 69, 0.15)' : status === 'busy' ? 'rgba(255, 193, 7, 0.15)' : 'rgba(220, 53, 69, 0.15)',
                  color: status === 'available' ? 'var(--primary-green)' : status === 'busy' ? '#ff9800' : '#dc3545',
                  fontWeight: 'bold'
                }} 
                value={status} 
                onChange={(e) => handleStatusChange(e.target.value)}
              >
                <option value="available" style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text-primary)' }}>🟢 Available</option>
                <option value="busy" style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text-primary)' }}>🟡 Busy</option>
                <option value="full" style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text-primary)' }}>🔴 Full</option>
              </select>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-around', textAlign: 'center' }}>
              <div>
                <p style={styles.statLabel}>ACTIVE PATIENTS</p>
                <h2 style={styles.statNum}>{dashboardData.patient_count}</h2>
              </div>
              <div>
                <p style={styles.statLabel}>AI WAIT TIME</p>
                <h2 style={{ ...styles.statNum, color: status === 'full' ? '#dc3545' : 'var(--primary-green)' }}>
                  {status === 'full' ? 'N/A' : `${dashboardData.wait_time}m`}
                </h2>
              </div>
            </div>
          </div>

          <div style={styles.card}>
            <h2 style={styles.sectionTitle}>Capacity</h2>
            <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '15px' }}>Occupied: {dashboardData.patient_count} / {dashboardData.total_capacity}</p>
            <div style={{ height: '10px', backgroundColor: 'var(--badge-bg)', borderRadius: '5px', overflow: 'hidden', marginBottom: '15px' }}>
                <div style={{ 
                    height: '100%', 
                    width: `${Math.min((dashboardData.patient_count / dashboardData.total_capacity) * 100, 100)}%`, 
                    backgroundColor: status === 'available' ? 'var(--primary-green)' : status === 'busy' ? '#ffc107' : '#dc3545'
                }}></div>
            </div>
          </div>
        </div>

        {/* Right Column: Registration Form */}
        <div style={styles.card}>
          <h2 style={styles.sectionTitle}>Admit New Patient</h2>
          <form onSubmit={handlePatientSubmit}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                    <label style={styles.fieldLabel}>CNIC</label>
                    <input style={styles.input} type="text" placeholder="12345-6789012-3" value={patientForm.cnic} onChange={(e) => {
                        let val = e.target.value.replace(/\D/g, ''); // Remove non-digits
                        if (val.length > 13) val = val.substring(0, 13); // Max 13 digits
                        let formatted = val;
                        if (val.length > 5 && val.length <= 12) formatted = val.substring(0, 5) + '-' + val.substring(5);
                        else if (val.length > 12) formatted = val.substring(0, 5) + '-' + val.substring(5, 12) + '-' + val.substring(12);
                        setPatientForm({...patientForm, cnic: formatted});
                    }} required minLength="15" maxLength="15" />
                </div>
                <div>
                    <label style={styles.fieldLabel}>Full Name</label>
                    <input style={styles.input} type="text" placeholder="e.g. Ahmad Ali" value={patientForm.name} onChange={(e) => setPatientForm({...patientForm, name: e.target.value})} required />
                </div>
                <div>
                    <label style={styles.fieldLabel}>Age</label>
                    <input style={styles.input} type="number" placeholder="e.g. 25" value={patientForm.age} onChange={(e) => setPatientForm({...patientForm, age: e.target.value})} required />
                </div>
                <div>
                    <label style={styles.fieldLabel}>Gender</label>
                    <select style={styles.input} value={patientForm.gender} onChange={(e) => setPatientForm({...patientForm, gender: e.target.value})}>
                    <option value="Male" style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text-primary)' }}>Male</option>
                    <option value="Female" style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text-primary)' }}>Female</option>
                    <option value="Other" style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text-primary)' }}>Other</option>
                    </select>
                </div>
            </div>

            <h3 style={{fontSize: '14px', color: 'var(--primary-blue)', marginTop: '10px', marginBottom: '10px', borderBottom: '1px solid var(--border-color)', paddingBottom: '5px'}}>Vitals (Optional)</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                <div>
                    <label style={styles.fieldLabel}>BP</label>
                    <input style={styles.input} type="text" placeholder="120/80" value={patientForm.bp} onChange={(e) => setPatientForm({...patientForm, bp: e.target.value})} />
                </div>
                <div>
                    <label style={styles.fieldLabel}>Temp (°F)</label>
                    <input style={styles.input} type="number" step="0.1" placeholder="98.6" value={patientForm.temp} onChange={(e) => setPatientForm({...patientForm, temp: e.target.value})} />
                </div>
                <div>
                    <label style={styles.fieldLabel}>Pulse</label>
                    <input style={styles.input} type="number" placeholder="72" value={patientForm.pulse} onChange={(e) => setPatientForm({...patientForm, pulse: e.target.value})} />
                </div>
            </div>

            <div style={{ marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '10px', backgroundColor: 'var(--badge-bg)', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                <input type="checkbox" id="priority" checked={patientForm.priority} onChange={(e) => setPatientForm({...patientForm, priority: e.target.checked})} style={{ width: '18px', height: '18px', cursor: 'pointer' }} />
                <label htmlFor="priority" style={{ fontWeight: 'bold', color: 'var(--text-primary)', cursor: 'pointer', margin: 0 }}>Mark as Priority Queue (Elderly, Disabled, Pregnant)</label>
            </div>

            <button type="submit" style={styles.button}>Register & Admit Patient</button>
          </form>
        </div>
      </div>

      {/* Recent Activity Table */}
      <div style={{ maxWidth: '900px', margin: '0 auto 40px auto', padding: '0 20px' }}>
        <div style={styles.card}>
          <h2 style={styles.sectionTitle}>Recently Admitted Patients</h2>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--border-color)' }}>
                  <th style={styles.th}>Patient Name</th>
                  <th style={styles.th}>Age/Gender</th>
                  <th style={styles.th}>Entry Time</th>
                  <th style={styles.th}>Status</th>
                  <th style={styles.th}>Action</th>
                </tr>
              </thead>
              <tbody>
                {dashboardData.recent_patients.map(p => (
                  <tr key={p.id} style={{ borderBottom: '1px solid var(--border-color)', transition: 'background-color 0.2s ease' }}>
                    <td style={styles.td}>{p.name}</td>
                    <td style={styles.td}>{p.age}y / {p.gender}</td>
                    <td style={styles.td}>{p.entry_time}</td>
                    <td style={styles.td}>
                      <span style={{ 
                          color: p.status === 'Admitted' ? 'var(--primary-green)' : 'var(--text-secondary)',
                          fontWeight: 'bold',
                          fontSize: '13px'
                      }}>
                          ● {p.status}
                      </span>
                    </td>
                    <td style={styles.td}>
                      {p.status === 'Admitted' && (
                          <button 
                              onClick={() => handleDischarge(p.id)}
                              style={styles.dischargeBtn}
                          >
                              Discharge
                          </button>
                      )}
                    </td>
                  </tr>
                ))}
                {dashboardData.recent_patients.length === 0 && (
                    <tr>
                        <td colSpan="5" style={{ textAlign: 'center', padding: '20px', color: 'var(--text-secondary)' }}>No recent patients found.</td>
                    </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Floating Premium Toast Notifications */}
      {toast && (
        <div style={{
          position: 'fixed',
          top: '80px',
          right: '20px',
          backgroundColor: toast.type === 'success' ? 'var(--primary-green)' : toast.type === 'error' ? '#dc3545' : 'var(--primary-blue)',
          color: '#fff',
          padding: '16px 24px',
          borderRadius: '10px',
          boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
          zIndex: 1000,
          fontWeight: 'bold',
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          animation: 'slideIn 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards',
          fontSize: '14px',
          borderLeft: '5px solid rgba(0,0,0,0.2)',
          transition: 'all 0.3s ease'
        }}>
          <span style={{ fontSize: '18px' }}>{toast.type === 'success' ? '✅' : toast.type === 'error' ? '❌' : '📢'}</span>
          <span>{toast.message}</span>
        </div>
      )}

      {/* Custom Stylesheet block for slideIn animation */}
      <style>{`
        @keyframes slideIn {
          from {
            transform: translateY(-20px) scale(0.95);
            opacity: 0;
          }
          to {
            transform: translateY(0) scale(1);
            opacity: 1;
          }
        }
      `}</style>
    </div>
  );
};

const styles = {
  page: { backgroundColor: 'var(--bg-primary)', minHeight: '100vh', fontFamily: '"Segoe UI", Roboto, sans-serif', transition: 'background-color 0.3s ease, color 0.3s ease' },
  container: { maxWidth: '900px', margin: '40px auto', padding: '20px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '30px' },
  card: { backgroundColor: 'var(--bg-card)', borderRadius: '12px', boxShadow: 'var(--card-shadow)', border: '1px solid var(--border-color)', padding: '30px', transition: 'all 0.3s ease' },
  sectionTitle: { color: 'var(--primary-blue)', fontSize: '18px', marginBottom: '20px', borderBottom: '2px solid var(--border-color)', paddingBottom: '10px', fontWeight: 'bold', transition: 'all 0.3s ease' },
  input: { width: '100%', padding: '12px', marginBottom: '15px', borderRadius: '6px', border: '1px solid var(--border-color)', boxSizing: 'border-box', outline: 'none', backgroundColor: 'var(--input-bg)', color: 'var(--text-primary)', transition: 'all 0.3s ease' },
  button: { width: '100%', padding: '12px', backgroundColor: 'var(--primary-blue)', color: 'white', border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer', transition: 'all 0.3s ease' },
  fieldLabel: { fontWeight: '600', fontSize: '13px', color: 'var(--text-primary)', display: 'block', marginBottom: '5px', transition: 'all 0.3s ease' },
  statLabel: { fontSize: '11px', color: 'var(--text-secondary)', margin: '0 0 5px 0', fontWeight: 'bold', transition: 'all 0.3s ease' },
  statNum: { fontSize: '36px', margin: 0, color: 'var(--text-primary)', fontWeight: 'bold', transition: 'all 0.3s ease' },
  th: { padding: '12px', fontSize: '13px', color: 'var(--primary-blue)', fontWeight: 'bold', transition: 'all 0.3s ease' },
  td: { padding: '12px', fontSize: '14px', color: 'var(--text-primary)', transition: 'all 0.3s ease' },
  dischargeBtn: { backgroundColor: 'transparent', color: '#dc3545', border: '1px solid #dc3545', padding: '5px 10px', borderRadius: '4px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold', transition: 'all 0.2s ease' },
};

export default StaffDashboard;
