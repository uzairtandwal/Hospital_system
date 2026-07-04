import React, { useState, useEffect, useRef } from 'react';
import Navbar from '../components/Navbar';
import AmbulanceSimulator from '../components/AmbulanceSimulator';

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

const getRoomAndDiseaseForDepartment = (name) => {
  const nameL = name.toLowerCase();
  if (nameL.includes('cardiology') || nameL.includes('dil') || nameL.includes('heart')) {
    return { room: '101', disease: 'Cardiology (Dil ke amraz)' };
  } else if (nameL.includes('orthopedics') || nameL.includes('haddi') || nameL.includes('bone')) {
    return { room: '102', disease: 'Orthopedics (Haddi aur Jor)' };
  } else if (nameL.includes('dermatology') || nameL.includes('skin') || nameL.includes('jild')) {
    return { room: '103', disease: 'Dermatology (Jild ke amraz)' };
  } else if (nameL.includes('emergency') || nameL.includes('tashweesh') || nameL.includes('accident')) {
    return { room: '105', disease: 'Emergency Room' };
  } else if (nameL.includes('pediatric') || nameL.includes('bacha') || nameL.includes('child')) {
    return { room: '106', disease: 'Pediatric (Bachon ke amraz)' };
  } else if (nameL.includes('maternity') || nameL.includes('pregnant') || nameL.includes('aurat')) {
    return { room: '107', disease: 'Maternity (Zacha Bacha ward)' };
  } else {
    return { room: '104', disease: 'General OPD (Aam check-up)' };
  }
};

// Native Speech Synthesis Announcement for Patient Search Screen
const announceTokenForPatient = (tokenNumber, hospitalName, departmentName) => {
  try {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel(); // cancel any active speech
    
    const info = getRoomAndDiseaseForDepartment(departmentName);
    
    // 1. English Utterance
    const engText = `Attention please, Token number ${tokenNumber} for ${hospitalName}, ${info.disease} department. Please proceed to Room number ${info.room}.`;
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
        urText = `توجہ فرمائیں، ${hospitalName} کا ٹوکن نمبر ${tokenNumber}، کمرہ نمبر ${info.room} میں تشریف لائیں۔`;
      } else {
        urText = `ध्यान दें, ${hospitalName} का टोकन नंबर ${tokenNumber}, कमरा नंबर ${info.room} में संपर्क करें।`;
      }
      urUtterance = new SpeechSynthesisUtterance(urText);
      urUtterance.voice = urVoice;
      urUtterance.lang = urVoice.lang;
      urUtterance.rate = 0.82;
    } else {
      // Fallback: Roman Urdu spoken by default/English voice, slightly slower for pronunciation clarity
      const fallbackText = `${hospitalName}, Token number ${tokenNumber}, Room number ${info.room} mein rabta karein.`;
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

const PatientSearch = () => {
  const [divisions, setDivisions] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [tehsils, setTehsils] = useState([]);
  const [departments, setDepartments] = useState([]);

  const [selectedDivision, setSelectedDivision] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState('');
  const [selectedTehsil, setSelectedTehsil] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('');

  const [results, setResults] = useState([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [ambulanceMode, setAmbulanceMode] = useState(false);
  
  // Rush prediction state
  const [activeRushGraph, setActiveRushGraph] = useState(null);
  const [rushData, setRushData] = useState({});
  const [rushMode, setRushMode] = useState('daily'); // 'daily' or 'weekly'
  const [activeAmbulanceHospital, setActiveAmbulanceHospital] = useState(null);

  const prevServingRef = useRef({});

  const [aiTriageAlert, setAiTriageAlert] = useState(null);
  const [isAiEmergency, setIsAiEmergency] = useState(false);

  useEffect(() => {
    const handleTriage = (e) => {
      const { departments: recommendedDepts, emergency } = e.detail;
      if (!recommendedDepts || recommendedDepts.length === 0) return;

      setIsAiEmergency(emergency);
      setAiTriageAlert(recommendedDepts);

      const match = departments.find(d => 
        recommendedDepts.some(recName => 
          d.name.toLowerCase().includes(recName.toLowerCase()) || 
          recName.toLowerCase().includes(d.name.toLowerCase())
        )
      );

      if (match) {
        setSelectedDepartment(match.id);
      }
      
      if (emergency) {
        setAmbulanceMode(true);
      }
    };

    const handleAmbulanceDispatch = (e) => {
      console.log("Global AI dispatching ambulance to location:", e.detail.location);
    };

    window.addEventListener('ai-select-department', handleTriage);
    window.addEventListener('ai-dispatch-ambulance', handleAmbulanceDispatch);

    return () => {
      window.removeEventListener('ai-select-department', handleTriage);
      window.removeEventListener('ai-dispatch-ambulance', handleAmbulanceDispatch);
    };
  }, [departments]);

  // Load divisions and department types on mount
  useEffect(() => {
    fetch(`${API}/divisions/`)
      .then(res => res.json())
      .then(data => setDivisions(data));

    fetch(`${API}/departments/`)
      .then(res => res.json())
      .then(data => setDepartments(data));
  }, []);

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

  // Load districts when division changes
  useEffect(() => {
    if (selectedDivision) {
      fetch(`${API}/districts/?division_id=${selectedDivision}`)
        .then(res => res.json())
        .then(data => {
          setDistricts(data);
          setSelectedDistrict('');
          setTehsils([]);
          setSelectedTehsil('');
        });
    }
  }, [selectedDivision]);

  // Load tehsils when district changes
  useEffect(() => {
    if (selectedDistrict) {
      fetch(`${API}/tehsils/?district_id=${selectedDistrict}`)
        .then(res => res.json())
        .then(data => {
          setTehsils(data);
          setSelectedTehsil('');
        });
    }
  }, [selectedDistrict]);

  // Polling for real-time updates (Step 4)
  useEffect(() => {
    if (results.length === 0) return;
    
    const interval = setInterval(() => {
      // Create an array of promises to fetch status for each hospital
      const statusPromises = results.map(h => 
        fetch(`${API}/status/${h.id}/${selectedDepartment}/`)
          .then(res => res.json())
          .then(data => ({
             ...h,
             status: data.status || h.status,
             current_patients: data.current_patients !== undefined ? data.current_patients : h.current_patients,
             wait_time: data.wait_time !== undefined ? data.wait_time : h.wait_time,
             current_serving: data.current_serving !== undefined ? data.current_serving : h.current_serving,
             last_issued: data.last_issued !== undefined ? data.last_issued : h.last_issued,
             doctors: data.doctors !== undefined ? data.doctors : h.doctors
          }))
          .catch(() => h)
      );

      Promise.all(statusPromises).then(updatedResults => {
        // Compare with prevServingRef to see if any token was called (advanced)
        updatedResults.forEach(h => {
          const key = `${h.id}-${selectedDepartment}`;
          const prevVal = prevServingRef.current[key];
          const newVal = h.current_serving;
          
          if (prevVal !== undefined && newVal > prevVal) {
            // Find department name
            const dept = departments.find(d => String(d.id) === String(selectedDepartment));
            const deptName = dept ? dept.name : 'Department';
            
            // Play chime and announce
            playChime();
            setTimeout(() => {
              announceTokenForPatient(newVal, h.name, deptName);
            }, 850);
          }
          // Update the ref
          prevServingRef.current[key] = newVal;
        });

        setResults(updatedResults);
      });
    }, 10000); // 10 seconds

    return () => clearInterval(interval);
  }, [results, selectedDepartment, departments]);

  const fetchRushData = (hospitalId) => {
    if (activeRushGraph === hospitalId) {
      setActiveRushGraph(null);
      return;
    }
    setActiveRushGraph(hospitalId);
    
    if (!rushData[hospitalId]) {
      fetch(`${API}/rush-prediction/${hospitalId}/${selectedDepartment}/`)
        .then(res => res.json())
        .then(data => {
          if (data.success) {
            setRushData(prev => ({
              ...prev, 
              [hospitalId]: { daily: data.daily, weekly: data.weekly }
            }));
          }
        });
    }
  };

  const handleSearch = () => {
    if (!selectedDivision || !selectedDepartment) {
      alert('Kam az kam Division aur Department select karein!');
      return;
    }

    setLoading(true);
    setSearched(false);

    // Call search API with selected IDs
    let url = `${API}/search/?division=${selectedDivision}&department=${selectedDepartment}`;
    if (selectedDistrict) {
      url += `&district=${selectedDistrict}`;
    }
    if (selectedTehsil) {
      url += `&tehsil=${selectedTehsil}`;
    }

    fetch(url)
      .then(res => res.json())
      .then(data => {
        const resultsArray = Array.isArray(data) ? data : [];
        setResults(resultsArray);
        
        // Initialize prevServingRef
        const initialServings = {};
        resultsArray.forEach(h => {
          const key = `${h.id}-${selectedDepartment}`;
          initialServings[key] = h.current_serving;
        });
        prevServingRef.current = initialServings;

        setSearched(true);
        setLoading(false);
        
        if (!Array.isArray(data)) {
          console.error('API returned non-array data:', data);
        }
      })
      .catch(err => {
        console.error('Search error:', err);
        setResults([]);
        setLoading(false);
      });
  };

  const getStatusColor = (status) => {
    if (status === 'available') return '#28a745';
    if (status === 'busy') return '#ffc107';
    return '#dc3545';
  };

  const getStatusText = (status) => {
    if (status === 'available') return '✅ Available';
    if (status === 'busy') return '⚠️ Busy';
    return '❌ Full';
  };

  const resultsToProcess = Array.isArray(results) ? results : [];
  const displayedResults = ambulanceMode 
    ? [...resultsToProcess].filter(h => h.status !== 'full').sort((a, b) => a.wait_time - b.wait_time)
    : resultsToProcess;

  return (
    <div style={styles.page}>
      <Navbar />
      <div style={styles.container}>
        <h2 style={styles.heading}>Hospital Availability Check</h2>
        <p style={styles.sub}>Select your location and department for real-time triage.</p>

        {aiTriageAlert && (
          <div style={{
            backgroundColor: isAiEmergency ? 'rgba(220, 53, 69, 0.12)' : 'rgba(0, 123, 255, 0.08)',
            border: `2px solid ${isAiEmergency ? '#dc3545' : 'var(--primary-blue)'}`,
            borderRadius: '12px',
            padding: '20px',
            marginBottom: '25px',
            position: 'relative',
            transition: 'all 0.3s ease',
            boxShadow: isAiEmergency ? '0 0 15px rgba(220, 53, 69, 0.2)' : 'none'
          }}>
            <button 
              onClick={() => { setAiTriageAlert(null); setIsAiEmergency(false); }}
              style={{ position: 'absolute', top: '10px', right: '15px', background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer', color: 'var(--text-secondary)' }}
            >
              ✕
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
              <span style={{ fontSize: '24px' }}>{isAiEmergency ? '🚨' : '🤖'}</span>
              <strong style={{ fontSize: '16px', color: isAiEmergency ? '#dc3545' : 'var(--primary-blue)' }}>
                {isAiEmergency ? 'Emergency Triage Alert' : 'AI Department Recommendation'}
              </strong>
            </div>
            <p style={{ margin: '0 0 10px 0', fontSize: '14px', color: 'var(--text-primary)', lineHeight: '1.5' }}>
              {isAiEmergency ? (
                <span>
                  <strong>Critical symptoms detected!</strong> Recommended department: <strong>Emergency</strong>. Please seek immediate medical attention and call an ambulance immediately.
                </span>
              ) : (
                <span>
                  Apke symptoms ke mutabiq AI ne <strong>{aiTriageAlert.join(' & ')}</strong> department tajweez kiya hai. Filter automatically select kar liya gaya hai. Neeche <strong>Find Hospitals</strong> button dabayein.
                </span>
              )}
            </p>
            {isAiEmergency && (
              <div style={{ display: 'flex', gap: '10px', marginTop: '15px' }}>
                <button 
                  onClick={() => window.open('tel:1122')}
                  style={{ padding: '8px 16px', backgroundColor: '#dc3545', color: 'white', border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer' }}
                >
                  📞 Call 1122
                </button>
              </div>
            )}
          </div>
        )}

        <div style={styles.searchBox}>
          {/* Division Selector */}
          <div style={styles.group}>
            <label style={styles.label}>Select Division</label>
            <select
              style={styles.select}
              value={selectedDivision}
              onChange={e => setSelectedDivision(e.target.value)}
            >
              <option value="">-- Choose Division --</option>
              {divisions.map(d => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>

          {/* District Selector */}
          {selectedDivision && (
            <div style={styles.group}>
              <label style={styles.label}>Select District</label>
              <select
                style={styles.select}
                value={selectedDistrict}
                onChange={e => setSelectedDistrict(e.target.value)}
              >
                <option value="">-- Choose District --</option>
                {districts.map(d => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
          )}

          {/* Tehsil Selector */}
          {selectedDistrict && (
            <div style={styles.group}>
              <label style={styles.label}>Select Tehsil</label>
              <select
                style={styles.select}
                value={selectedTehsil}
                onChange={e => setSelectedTehsil(e.target.value)}
              >
                <option value="">-- Choose Tehsil --</option>
                {tehsils.map(t => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
          )}

          {/* AI Symptom Triage (Step 5) */}
          <div style={{...styles.group, backgroundColor: 'var(--bg-primary)', padding: '15px', borderRadius: '10px', border: '1px solid var(--border-color)', transition: 'all 0.3s ease'}}>
            <label style={{...styles.label, color: 'var(--primary-blue)'}}>🤖 AI Symptom Triage (Bimari likhein)</label>
            <div style={{display: 'flex', gap: '10px'}}>
              <input 
                type="text" 
                list="symptom-suggestions"
                placeholder="e.g. mujhe dil mein dard hai aur saans nahi aa rahi"
                style={{
                  width: '100%', padding: '12px', borderRadius: '8px', 
                  border: '1px solid var(--border-color)', fontSize: '15px', outline: 'none',
                  backgroundColor: 'var(--input-bg)', color: 'var(--text-primary)',
                  transition: 'all 0.3s ease',
                  flex: 1, marginBottom: 0
                }}
                id="symptoms-input"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const val = e.target.value;
                    if (!val) return;
                    fetch(`${API}/triage/`, {
                      method: 'POST',
                      headers: {'Content-Type': 'application/json'},
                      body: JSON.stringify({symptoms: val})
                    })
                    .then(res => res.json())
                    .then(data => {
                      if (data.department_id) {
                        // Dispatch global event instead of simple alert
                        const triageEvent = new CustomEvent('ai-select-department', {
                          detail: { 
                            departments: [data.predicted_department], 
                            emergency: data.predicted_department.toLowerCase().includes('emergency')
                          }
                        });
                        window.dispatchEvent(triageEvent);
                      } else {
                        alert("Bimari samajh nahi aayi, khud select karein.");
                      }
                    });
                  }
                }}
              />
              <datalist id="symptom-suggestions">
                <option value="mujhe dil mein dard hai aur saans nahi aarahi" />
                <option value="accident ho gaya hai khoon nikal raha hai" />
                <option value="tang toot gayi hai" />
                <option value="mujhe sakht bukhar hai aur khansi hai" />
                <option value="bacha ro raha hai usay bukhar hai" />
                <option value="jild par nishan hain aur kharish hai" />
              </datalist>
              <button 
                type="button"
                style={{padding: '12px 20px', backgroundColor: 'var(--primary-green)', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', transition: 'background-color 0.3s ease'}}
                onClick={() => {
                  const val = document.getElementById('symptoms-input').value;
                  if (!val) return;
                  fetch(`${API}/triage/`, {
                    method: 'POST',
                    headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify({symptoms: val})
                  })
                  .then(res => res.json())
                  .then(data => {
                    if (data.department_id) {
                      setSelectedDepartment(data.department_id);
                      alert(`AI ne ${data.predicted_department} tajweez kiya hai!`);
                    } else {
                      alert("Bimari samajh nahi aayi, khud select karein.");
                    }
                  });
                }}
              >
                Triage
              </button>
            </div>
            <p style={{fontSize: '11px', color: 'var(--text-secondary)', marginTop: '5px', marginBottom: 0}}>Likh kar Triage dabayen ya Enter karein. AI khud department select kar dega.</p>
          </div>

          {/* Department Type Icons */}
          <div style={styles.group}>
            <label style={styles.label}>Medical Department</label>
            <div style={styles.deptGrid}>
              {departments.map(d => (
                <button
                  key={d.id}
                  style={String(selectedDepartment) === String(d.id) ? styles.deptActive : styles.deptBtn}
                  onClick={() => setSelectedDepartment(d.id)}
                >
                  <span style={{ fontSize: '20px' }}>{d.icon}</span><br/>{d.name}
                </button>
              ))}
            </div>
          </div>

          {/* Ambulance Mode Toggle */}
          <div style={{...styles.group, backgroundColor: ambulanceMode ? '#ffebee' : 'var(--bg-card)', padding: '15px', borderRadius: '10px', border: ambulanceMode ? '2px solid #dc3545' : '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', transition: 'all 0.3s ease'}}>
            <div>
              <label style={{...styles.label, color: ambulanceMode ? '#dc3545' : 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '8px'}}>
                🚑 Ambulance Mode {ambulanceMode && '(ON)'}
              </label>
              <p style={{fontSize: '11px', color: 'var(--text-secondary)', margin: '5px 0 0 0'}}>Enable for emergency. Shows fastest available hospitals first.</p>
            </div>
            <label style={{ position: 'relative', display: 'inline-block', width: '50px', height: '28px' }}>
              <input type="checkbox" checked={ambulanceMode} onChange={() => setAmbulanceMode(!ambulanceMode)} style={{ opacity: 0, width: 0, height: 0 }} />
              <span style={{ position: 'absolute', cursor: 'pointer', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: ambulanceMode ? '#dc3545' : '#ccc', transition: '.4s', borderRadius: '34px' }}>
                <span style={{ position: 'absolute', content: '""', height: '20px', width: '20px', left: ambulanceMode ? '26px' : '4px', bottom: '4px', backgroundColor: 'white', transition: '.4s', borderRadius: '50%' }}></span>
              </span>
            </label>
          </div>

          <button style={styles.searchBtn} onClick={handleSearch} disabled={loading}>
            {loading ? 'Searching...' : '🔍 Find Hospitals'}
          </button>
        </div>

        {/* Search Results Rendering */}
        {searched && displayedResults.length === 0 && (
          <div style={styles.noResult}>
            {ambulanceMode ? 'No available hospitals found for ambulance in this location.' : 'No hospitals found in this location for the selected department.'}
          </div>
        )}

        {displayedResults.length > 0 && (
          <div>
            <div style={{...styles.card, marginBottom: '30px'}}>
              <h3 style={{marginTop: 0, marginBottom: '15px', color: 'var(--text-primary)'}}>Availability Graph</h3>
              <div style={{display: 'flex', height: '25px', borderRadius: '12px', overflow: 'hidden', boxShadow: '0 2px 5px rgba(0,0,0,0.1)'}}>
                {(() => {
                  const available = displayedResults.filter(h => h.status === 'available').length;
                  const busy = displayedResults.filter(h => h.status === 'busy').length;
                  const full = displayedResults.filter(h => h.status === 'full').length;
                  const total = displayedResults.length;
                  return (
                    <>
                      <div style={{width: `${(available/total)*100}%`, backgroundColor: 'var(--primary-green)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontWeight: 'bold', fontSize: '12px'}}>{available > 0 && `${Math.round((available/total)*100)}%`}</div>
                      <div style={{width: `${(busy/total)*100}%`, backgroundColor: '#ffc107', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#333', fontWeight: 'bold', fontSize: '12px'}}>{busy > 0 && `${Math.round((busy/total)*100)}%`}</div>
                      <div style={{width: `${(full/total)*100}%`, backgroundColor: '#dc3545', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontWeight: 'bold', fontSize: '12px'}}>{full > 0 && `${Math.round((full/total)*100)}%`}</div>
                    </>
                  )
                })()}
              </div>
              <div style={{display: 'flex', justifyContent: 'center', gap: '20px', marginTop: '10px', fontSize: '13px', fontWeight: 'bold'}}>
                <span style={{color: 'var(--primary-green)'}}>🟢 Available</span>
                <span style={{color: '#ffb300'}}>🟡 Busy</span>
                <span style={{color: '#dc3545'}}>🔴 Full</span>
              </div>
            </div>

            <h3 style={styles.resultHead}>{displayedResults.length} Hospital(s) Found {ambulanceMode && <span style={{color: '#dc3545', fontSize: '16px'}}>🚑 (Fastest First)</span>}</h3>
            {displayedResults.map((h, i) => (
              <div key={i} style={{...styles.card, borderLeft: `6px solid ${getStatusColor(h.status)}`}}>
                <div style={styles.cardTop}>
                  <div>
                    <div style={styles.hospitalName}>{h.name}</div>
                    <div style={styles.hospitalInfo}>📍 {h.tehsil}, {h.district}</div>
                    <div style={styles.hospitalInfo}>📞 {h.phone}</div>
                  </div>
                  <div style={{...styles.statusBadge, backgroundColor: getStatusColor(h.status)}}>
                    {getStatusText(h.status)}
                  </div>
                </div>

                <div style={styles.cardStats}>
                  <div style={styles.stat}>
                    <div style={styles.statNum}>{h.current_patients}</div>
                    <div style={styles.statLabel}>Patients</div>
                  </div>
                  <div style={styles.stat}>
                    <div style={styles.statNum}>{h.doctors_available}</div>
                    <div style={styles.statLabel}>Doctors</div>
                  </div>
                  <div style={styles.stat}>
                    <div style={styles.statNum}>{h.status === 'full' ? 'N/A' : `${h.wait_time} min`}</div>
                    <div style={styles.statLabel}>AI Wait Time</div>
                  </div>
                  <div style={styles.stat}>
                    <div style={styles.statNum}>{h.current_patients}/{h.total_capacity}</div>
                    <div style={styles.statLabel}>Capacity</div>
                  </div>
                </div>

                {/* Live Hill Trend Graph (Real-time Simulation) */}
                <div style={{ marginBottom: '25px', padding: '10px 15px', backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', transition: 'all 0.3s ease' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                    <span style={{ fontSize: '13px', fontWeight: 'bold', color: 'var(--text-primary)' }}>Live Patient Trend (Pichle 2 Ghantay)</span>
                    <span style={{ fontSize: '13px', color: 'var(--primary-green)', fontWeight: 'bold' }}>● Live</span>
                  </div>
                  {(() => {
                    const cp = h.current_patients;
                    const trend = [
                      Math.max(0, cp - 10), 
                      Math.max(0, cp - 5), 
                      cp + 2, 
                      Math.max(0, cp - 2), 
                      cp + 5, 
                      cp
                    ];
                    const maxVal = Math.max(...trend, 10);
                    
                    const points = trend.map((val, idx) => {
                      const x = (idx / (trend.length - 1)) * 100;
                      const y = 100 - ((val / maxVal) * 100);
                      return `${x},${y}`;
                    }).join(' ');

                    return (
                      <>
                        <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ width: '100%', height: '60px', overflow: 'visible' }}>
                          <defs>
                            <linearGradient id={`hillGrad-${h.id}`} x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="rgba(0, 123, 255, 0.5)" />
                              <stop offset="100%" stopColor="rgba(0, 123, 255, 0.0)" />
                            </linearGradient>
                          </defs>
                          <polygon points={`0,100 ${points} 100,100`} fill={`url(#hillGrad-${h.id})`} />
                          <polyline points={points} fill="none" stroke="var(--primary-blue)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                          <circle cx="100" cy={100 - ((cp / maxVal) * 100)} r="4" fill="#dc3545" stroke="#fff" strokeWidth="1" />
                        </svg>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: 'var(--text-secondary)', marginTop: '5px', borderTop: '1px dashed var(--border-color)', paddingTop: '5px', transition: 'border-color 0.3s ease' }}>
                          <span>-2 Hours</span>
                          <span>-1 Hour</span>
                          <span style={{ color: '#dc3545', fontWeight: 'bold' }}>Now ({cp})</span>
                        </div>
                      </>
                    );
                  })()}
                </div>

                {/* Token System Display */}
                <div style={{ backgroundColor: 'var(--bg-primary)', padding: '15px', borderRadius: '10px', marginBottom: '20px', borderLeft: '4px solid var(--primary-blue)', transition: 'all 0.3s ease' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 'bold' }}>Current Live Token</p>
                      <h2 style={{ margin: 0, color: 'var(--primary-blue)', fontSize: '28px' }}>#{h.current_serving !== undefined ? h.current_serving : '--'}</h2>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 'bold' }}>Last Issued Token</p>
                      <h3 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '20px' }}>#{h.last_issued !== undefined ? h.last_issued : '--'}</h3>
                    </div>
                  </div>
                  <p style={{ margin: '8px 0 0 0', fontSize: '12px', color: 'var(--text-secondary)' }}>*Hospital pohnchne par aapko agla token mil jayega.</p>
                </div>

                {/* Doctors Schedule & Availability */}
                <div style={styles.doctorsSection}>
                  <h4 style={styles.sectionTitle}>👨‍⚕️ Doctors Schedule & Availability</h4>
                  {(!h.doctors || h.doctors.length === 0) ? (
                    <div style={styles.warningBox}>
                      ⚠️ No doctors available at this time
                    </div>
                  ) : (
                    <>
                      {h.doctors.every(doc => !doc.is_available) && (
                        <div style={{...styles.warningBox, marginBottom: '12px'}}>
                          ⚠️ No doctors available at this time
                        </div>
                      )}
                      <div style={styles.doctorsGrid}>
                        {h.doctors.map((doc) => {
                          const formatTime = (timeStr) => {
                            if (!timeStr) return '';
                            const [hours, minutes] = timeStr.split(':');
                            const hr = parseInt(hours, 10);
                            const ampm = hr >= 12 ? 'PM' : 'AM';
                            const displayHour = hr % 12 || 12;
                            return `${displayHour}:${minutes} ${ampm}`;
                          };
                          
                          return (
                            <div key={doc.id} style={styles.doctorCard}>
                              <div style={styles.doctorHeader}>
                                <span style={styles.doctorName}>{doc.name}</span>
                                <span style={{
                                  ...styles.docStatusBadge,
                                  backgroundColor: doc.is_available ? 'rgba(40, 167, 69, 0.12)' : 'rgba(220, 53, 69, 0.12)',
                                  color: doc.is_available ? 'var(--primary-green)' : '#dc3545',
                                  border: `1px solid ${doc.is_available ? 'var(--primary-green)' : '#dc3545'}`
                                }}>
                                  {doc.is_available ? '🟢 Available' : '🔴 Off Duty'}
                                </span>
                              </div>
                              <div style={styles.doctorDetails}>
                                <div><strong>Specialty:</strong> {doc.specialty}</div>
                                <div><strong>Days:</strong> {doc.days}</div>
                                <div><strong>Shift:</strong> {formatTime(doc.start_time)} - {formatTime(doc.end_time)}</div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>

                {/* Rush Prediction Toggle */}
                <button
                  style={{ width: '100%', padding: '10px', backgroundColor: '#e2e8f0', color: '#333', border: 'none', borderRadius: '8px', fontSize: '14px', fontWeight: 'bold', cursor: 'pointer', marginBottom: '15px' }}
                  onClick={() => fetchRushData(h.id)}
                >
                  {activeRushGraph === h.id ? 'Hide Busiest Hours Graph 🔼' : 'View Busiest Hours (Rush Prediction) 📊'}
                </button>

                {activeRushGraph === h.id && rushData[h.id] && (
                  <div style={{ backgroundColor: 'var(--bg-card)', padding: '20px', borderRadius: '12px', marginBottom: '20px', border: '2px solid var(--border-color)', transition: 'all 0.3s ease' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
                      <h4 style={{ margin: 0, color: 'var(--primary-blue)', fontSize: '18px' }}>
                        {rushMode === 'daily' ? 'Aaj Ka Rush (Estimated)' : 'Poore Hafte Ka Rush'}
                      </h4>
                      <div style={{ display: 'flex', backgroundColor: 'var(--bg-primary)', borderRadius: '8px', padding: '3px', transition: 'all 0.3s ease' }}>
                        <button 
                          style={{ padding: '6px 12px', border: 'none', borderRadius: '6px', backgroundColor: rushMode === 'daily' ? 'var(--bg-card)' : 'transparent', color: rushMode === 'daily' ? 'var(--primary-blue)' : 'var(--text-secondary)', fontWeight: rushMode === 'daily' ? 'bold' : 'normal', cursor: 'pointer', fontSize: '13px', boxShadow: rushMode === 'daily' ? '0 2px 4px rgba(0,0,0,0.1)' : 'none', transition: 'all 0.3s ease' }}
                          onClick={() => setRushMode('daily')}
                        >
                          Aaj (Today)
                        </button>
                        <button 
                          style={{ padding: '6px 12px', border: 'none', borderRadius: '6px', backgroundColor: rushMode === 'weekly' ? 'var(--bg-card)' : 'transparent', color: rushMode === 'weekly' ? 'var(--primary-blue)' : 'var(--text-secondary)', fontWeight: rushMode === 'weekly' ? 'bold' : 'normal', cursor: 'pointer', fontSize: '13px', boxShadow: rushMode === 'weekly' ? '0 2px 4px rgba(0,0,0,0.1)' : 'none', transition: 'all 0.3s ease' }}
                          onClick={() => setRushMode('weekly')}
                        >
                          Hafta (Weekly)
                        </button>
                      </div>
                    </div>

                    {rushMode === 'daily' ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                        {(() => {
                          const daily = rushData[h.id].daily;
                          const max = Math.max(...daily, 1);
                          
                          const blocks = [
                            { label: 'Subah (8am - 12pm)', val: (daily[8]+daily[9]+daily[10]+daily[11])/4 },
                            { label: 'Dopehar (12pm - 4pm)', val: (daily[12]+daily[13]+daily[14]+daily[15])/4 },
                            { label: 'Shaam (4pm - 8pm)', val: (daily[16]+daily[17]+daily[18]+daily[19])/4 },
                            { label: 'Raat (8pm - 12am)', val: (daily[20]+daily[21]+daily[22]+daily[23])/4 }
                          ];

                          return blocks.map((b, i) => {
                            const pct = Math.min(Math.round((b.val / max) * 100), 100);
                            const color = pct > 75 ? '#dc3545' : pct > 40 ? '#ffc107' : 'var(--primary-green)';
                            const text = pct > 75 ? 'Full Rush 🔴' : pct > 40 ? 'Normal 🟡' : 'Bilkul Free 🟢';
                            
                            return (
                              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                                <div style={{ width: '140px', fontWeight: 'bold', fontSize: '13px', color: 'var(--text-secondary)' }}>{b.label}</div>
                                <div style={{ flex: 1, backgroundColor: 'var(--bg-primary)', borderRadius: '8px', height: '24px', overflow: 'hidden', position: 'relative' }}>
                                  <div style={{ width: `${pct}%`, backgroundColor: color, height: '100%', transition: 'width 0.5s' }}></div>
                                  <div style={{ position: 'absolute', top: 0, left: '10px', height: '100%', display: 'flex', alignItems: 'center', fontSize: '11px', color: pct > 10 ? '#fff' : 'var(--text-primary)', fontWeight: 'bold', textShadow: pct > 10 ? '0px 1px 2px rgba(0,0,0,0.5)' : 'none' }}>
                                    {pct}% ({text})
                                  </div>
                                </div>
                              </div>
                            );
                          });
                        })()}
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                        {(() => {
                          const weekly = rushData[h.id].weekly;
                          const max = Math.max(...weekly, 1);
                          const days = ['Somwar (Mon)', 'Mangal (Tue)', 'Bodh (Wed)', 'Jumairat (Thu)', 'Jumma (Fri)', 'Hafta (Sat)', 'Itwar (Sun)'];

                          return days.map((d, i) => {
                            const pct = Math.min(Math.round((weekly[i] / max) * 100), 100);
                            const color = pct > 75 ? '#dc3545' : pct > 40 ? '#ffc107' : 'var(--primary-green)';
                            const text = pct > 75 ? 'Zyada Rush 🔴' : pct > 40 ? 'Normal 🟡' : 'Free 🟢';
                            
                            return (
                              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                                <div style={{ width: '120px', fontWeight: 'bold', fontSize: '13px', color: 'var(--text-secondary)' }}>{d}</div>
                                <div style={{ flex: 1, backgroundColor: 'var(--bg-primary)', borderRadius: '8px', height: '24px', overflow: 'hidden', position: 'relative' }}>
                                  <div style={{ width: `${pct}%`, backgroundColor: color, height: '100%', transition: 'width 0.5s' }}></div>
                                  <div style={{ position: 'absolute', top: 0, left: '10px', height: '100%', display: 'flex', alignItems: 'center', fontSize: '11px', color: pct > 10 ? '#fff' : 'var(--text-primary)', fontWeight: 'bold', textShadow: pct > 10 ? '0px 1px 2px rgba(0,0,0,0.5)' : 'none' }}>
                                    {pct}% ({text})
                                  </div>
                                </div>
                              </div>
                            );
                          });
                        })()}
                      </div>
                    )}
                    
                    <p style={{ fontSize: '12px', color: 'var(--text-primary)', textAlign: 'center', marginTop: '15px', marginBottom: 0, padding: '10px', backgroundColor: 'var(--bg-primary)', borderRadius: '6px', border: '1px solid var(--border-color)' }}>
                      💡 <strong>Mashwara:</strong> Jis waqt graph <strong>Green (Bilkul Free)</strong> ho, us waqt aayen taake aapko line mein intezar na karna paray.
                    </p>
                  </div>
                )}

                {h.status !== 'full' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <button
                      style={styles.navigateBtn}
                      onClick={() => window.open(`https://www.google.com/maps/search/${h.name}+${h.district}`, '_blank')}
                    >
                      🗺️ Navigate to Hospital
                    </button>
                    {ambulanceMode && (
                      <button
                        style={{ ...styles.navigateBtn, backgroundColor: '#dc3545', transition: 'background-color 0.3s ease' }}
                        onClick={() => setActiveAmbulanceHospital(h)}
                      >
                        🚑 Request Emergency Ambulance
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Ambulance Dispatch Tracker Modal */}
      {activeAmbulanceHospital && (
        <AmbulanceSimulator 
          hospital={activeAmbulanceHospital} 
          onClose={() => setActiveAmbulanceHospital(null)} 
        />
      )}
    </div>
  );
};

const styles = {
  page: { minHeight: '100vh', backgroundColor: 'var(--bg-primary)', fontFamily: '"Segoe UI", Arial, sans-serif', transition: 'background-color 0.3s ease' },
  container: { maxWidth: '800px', margin: '0 auto', padding: '30px 20px' },
  heading: { color: 'var(--primary-blue)', fontSize: '28px', fontWeight: 'bold', marginBottom: '8px', transition: 'color 0.3s ease' },
  sub: { color: 'var(--text-secondary)', fontSize: '15px', marginBottom: '30px', transition: 'color 0.3s ease' },
  searchBox: { backgroundColor: 'var(--bg-card)', padding: '30px', borderRadius: '15px', boxShadow: 'var(--card-shadow)', border: '1px solid var(--border-color)', marginBottom: '30px', transition: 'all 0.3s ease' },
  group: { marginBottom: '25px' },
  label: { display: 'block', fontWeight: 'bold', fontSize: '14px', color: 'var(--text-primary)', marginBottom: '10px', textTransform: 'uppercase', transition: 'color 0.3s ease' },
  select: { width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '15px', outline: 'none', backgroundColor: 'var(--input-bg)', color: 'var(--text-primary)', transition: 'all 0.3s ease' },
  deptGrid: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px' },
  deptBtn: { padding: '15px 10px', border: '1px solid var(--border-color)', borderRadius: '10px', backgroundColor: 'var(--bg-card)', color: 'var(--text-primary)', cursor: 'pointer', textAlign: 'center', transition: 'all 0.2s ease' },
  deptActive: { padding: '15px 10px', border: '2px solid var(--primary-blue)', borderRadius: '10px', backgroundColor: 'var(--badge-bg)', color: 'var(--primary-blue)', fontWeight: 'bold', cursor: 'pointer', textAlign: 'center', transition: 'all 0.2s ease' },
  searchBtn: { width: '100%', padding: '15px', backgroundColor: 'var(--primary-blue)', color: '#fff', border: 'none', borderRadius: '8px', fontSize: '16px', fontWeight: 'bold', cursor: 'pointer', transition: 'background-color 0.3s ease' },
  noResult: { backgroundColor: 'var(--bg-card)', padding: '30px', borderRadius: '12px', textAlign: 'center', color: 'var(--text-secondary)', boxShadow: 'var(--card-shadow)', border: '1px solid var(--border-color)', transition: 'all 0.3s ease' },
  resultHead: { color: 'var(--text-primary)', fontSize: '20px', marginBottom: '20px', fontWeight: 'bold', transition: 'color 0.3s ease' },
  card: { backgroundColor: 'var(--bg-card)', borderRadius: '12px', padding: '20px', marginBottom: '20px', boxShadow: 'var(--card-shadow)', border: '1px solid var(--border-color)', transition: 'all 0.3s ease' },
  cardTop: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px' },
  hospitalName: { fontSize: '20px', fontWeight: 'bold', color: 'var(--primary-blue)', marginBottom: '5px', transition: 'color 0.3s ease' },
  hospitalInfo: { fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '3px', transition: 'color 0.3s ease' },
  statusBadge: { color: '#fff', padding: '8px 16px', borderRadius: '25px', fontSize: '12px', fontWeight: 'bold' },
  cardStats: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '15px', marginBottom: '20px', backgroundColor: 'var(--bg-primary)', padding: '15px', borderRadius: '10px', transition: 'background-color 0.3s ease' },
  stat: { textAlign: 'center' },
  statNum: { fontSize: '22px', fontWeight: 'bold', color: 'var(--primary-blue)', transition: 'color 0.3s ease' },
  statLabel: { fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px', transition: 'color 0.3s ease' },
  navigateBtn: { width: '100%', padding: '12px', backgroundColor: 'var(--primary-green)', color: '#fff', border: 'none', borderRadius: '8px', fontSize: '15px', fontWeight: 'bold', cursor: 'pointer', transition: 'background-color 0.3s ease' },
  doctorsSection: { marginBottom: '20px', padding: '15px', backgroundColor: 'var(--bg-primary)', borderRadius: '12px', border: '1px solid var(--border-color)', transition: 'all 0.3s ease' },
  sectionTitle: { margin: '0 0 12px 0', fontSize: '15px', fontWeight: 'bold', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' },
  warningBox: { backgroundColor: 'rgba(220, 53, 69, 0.08)', color: '#dc3545', padding: '12px', borderRadius: '8px', fontSize: '13px', fontWeight: 'bold', textAlign: 'center', border: '1px dashed #dc3545' },
  doctorsGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '12px' },
  doctorCard: { backgroundColor: 'var(--bg-card)', padding: '12px 15px', borderRadius: '10px', border: '1px solid var(--border-color)', boxShadow: '0 2px 4px rgba(0,0,0,0.02)', display: 'flex', flexDirection: 'column', gap: '8px', transition: 'all 0.3s ease' },
  doctorHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '6px' },
  doctorName: { fontSize: '14px', fontWeight: 'bold', color: 'var(--primary-blue)' },
  docStatusBadge: { fontSize: '11px', fontWeight: 'bold', padding: '3px 8px', borderRadius: '12px' },
  doctorDetails: { fontSize: '12px', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '4px' }
};

export default PatientSearch;
