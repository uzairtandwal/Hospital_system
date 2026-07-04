import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';

const API = 'http://localhost:8000/api';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('staff'); // Default to staff as they need DB login
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    
    if (role === 'patient') {
        // Patients don't need a DB login for searching
        localStorage.setItem('role', 'patient');
        navigate('/search');
        return;
    }

    setLoading(true);
    try {
        const response = await fetch(`${API}/login/`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });
        
        const data = await response.json();
        
        if (data.success) {
            localStorage.setItem('access', data.access);
            localStorage.setItem('refresh', data.refresh);
            localStorage.setItem('role', data.user.role);
            localStorage.setItem('user', JSON.stringify(data.user));
            navigate('/dashboard');
        } else {
            setError(data.message || 'Login nakam raha!');
        }
    } catch (err) {
        setError('Server se connection nahi ho pa raha!');
    } finally {
        setLoading(false);
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <div style={styles.logo}>🏥</div>
        <h2 style={styles.title}>Medical Login</h2>
        <p style={styles.subtitle}>Smart Hospital Availability & Triage</p>

        {error && <div style={styles.error}>{error}</div>}

        <form onSubmit={handleSubmit}>
          <div style={styles.roleRow}>
            <button
              type="button"
              style={role === 'patient' ? styles.roleActive : styles.roleBtn}
              onClick={() => setRole('patient')}
            >
              🧑‍⚕️ Mareez
            </button>
            <button
              type="button"
              style={role === 'staff' ? styles.roleActive : styles.roleBtn}
              onClick={() => setRole('staff')}
            >
              👨‍⚕️ Staff
            </button>
          </div>

          <div style={styles.group}>
            <label style={styles.label}>Email Address</label>
            <input
              type="email"
              placeholder="e.g. staff@hospital.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={styles.input}
              required={role === 'staff'}
            />
          </div>

          <div style={styles.group}>
            <label style={styles.label}>Password</label>
            <input
              type="password"
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={styles.input}
              required={role === 'staff'}
            />
          </div>

          <button type="submit" style={styles.button} disabled={loading}>
            {loading ? 'Processing...' : role === 'patient' ? 'Baghair Login Search Karein' : 'Staff Login Karein'}
          </button>
        </form>
        
        <p style={styles.hint}>
          Authorized access only for medical personnel.
        </p>
      </div>
    </div>
  );
};

const styles = {
  container: {
    display: 'flex', justifyContent: 'center',
    alignItems: 'center', height: '100vh',
    backgroundColor: 'var(--bg-primary)',
    fontFamily: '"Segoe UI", Arial, sans-serif',
    transition: 'background-color 0.3s ease',
  },
  card: {
    backgroundColor: 'var(--bg-card)', padding: '40px',
    borderRadius: '12px', boxShadow: 'var(--card-shadow)',
    width: '100%', maxWidth: '400px', textAlign: 'center',
    border: '1px solid var(--border-color)',
    transition: 'background-color 0.3s ease, box-shadow 0.3s ease, border-color 0.3s ease',
  },
  logo: { fontSize: '48px', marginBottom: '10px' },
  title: { color: 'var(--primary-blue)', fontSize: '26px', fontWeight: 'bold', margin: '0', transition: 'color 0.3s ease' },
  subtitle: { color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '30px', transition: 'color 0.3s ease' },
  error: { backgroundColor: '#ffe0e0', color: '#c00', padding: '12px',
    borderRadius: '6px', marginBottom: '20px', fontSize: '14px', border: '1px solid #fcc' },
  roleRow: { display: 'flex', gap: '10px', marginBottom: '25px' },
  roleBtn: {
    flex: 1, padding: '12px', border: '2px solid var(--border-color)',
    borderRadius: '8px', backgroundColor: 'var(--bg-card)',
    cursor: 'pointer', fontSize: '14px', fontWeight: '600', color: 'var(--text-secondary)',
    transition: 'all 0.3s ease',
  },
  roleActive: {
    flex: 1, padding: '12px', border: '2px solid var(--primary-blue)',
    borderRadius: '8px', backgroundColor: 'var(--badge-bg)',
    cursor: 'pointer', fontSize: '14px', fontWeight: '600', color: 'var(--primary-blue)',
    transition: 'all 0.3s ease',
  },
  group: { marginBottom: '20px', textAlign: 'left' },
  label: { display: 'block', marginBottom: '8px', fontSize: '14px',
    fontWeight: '600', color: 'var(--text-primary)', transition: 'color 0.3s ease' },
  input: {
    width: '100%', padding: '12px', borderRadius: '6px',
    border: '1px solid var(--border-color)', fontSize: '15px',
    boxSizing: 'border-box', outline: 'none',
    backgroundColor: 'var(--input-bg)',
    color: 'var(--text-primary)',
    transition: 'all 0.3s ease',
  },
  button: {
    width: '100%', padding: '14px', backgroundColor: 'var(--primary-blue)',
    color: '#fff', border: 'none', borderRadius: '6px',
    fontSize: '16px', fontWeight: 'bold', cursor: 'pointer', marginTop: '10px',
    transition: 'background-color 0.3s ease',
  },
  hint: { marginTop: '25px', fontSize: '12px', color: 'var(--text-secondary)', transition: 'color 0.3s ease' },
};

export default Login;
