import React, { useState, useEffect } from 'react';
import Navbar from '../components/Navbar';
import { useNavigate } from 'react-router-dom';

const API = 'http://localhost:8000/api';

const AdminDashboard = () => {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    fetch(`${API}/admin-stats/`)
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setStats(data);
        } else {
          alert('Failed to load stats');
        }
      })
      .catch(() => alert('Network error!'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div style={{ textAlign: 'center', marginTop: '50px' }}>Loading Admin Panel...</div>;
  if (!stats) return <div style={{ textAlign: 'center', marginTop: '50px' }}>Error loading data.</div>;

  return (
    <div style={styles.page}>
      <Navbar />
      
      <div style={styles.container}>
        <div style={{ textAlign: 'center', marginBottom: '40px' }}>
          <h1 style={{ color: 'var(--primary-blue)', margin: 0, transition: 'color 0.3s ease' }}>Central Admin Dashboard</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '15px', transition: 'color 0.3s ease' }}>District Health & Operations Overview</p>
        </div>

        {/* Top KPIs */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '20px', marginBottom: '40px' }}>
          <div style={styles.kpiCard}>
            <div style={styles.kpiIcon}>🏥</div>
            <div>
              <p style={styles.kpiLabel}>TOTAL HOSPITALS</p>
              <h2 style={styles.kpiValue}>{stats.total_hospitals}</h2>
            </div>
          </div>
          <div style={styles.kpiCard}>
            <div style={styles.kpiIcon}>🤒</div>
            <div>
              <p style={styles.kpiLabel}>ACTIVE PATIENTS (ADMITTED)</p>
              <h2 style={styles.kpiValue}>{stats.active_patients}</h2>
            </div>
          </div>
          <div style={styles.kpiCard}>
            <div style={styles.kpiIcon}>⏱️</div>
            <div>
              <p style={styles.kpiLabel}>AVG DISTRICT WAIT TIME</p>
              <h2 style={{...styles.kpiValue, color: stats.average_wait_time > 30 ? '#dc3545' : 'var(--primary-green)'}}>{stats.average_wait_time} min</h2>
            </div>
          </div>
        </div>

        {/* Busiest Hospitals Table */}
        <div style={styles.card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '2px solid var(--border-color)', paddingBottom: '15px', transition: 'border-color 0.3s ease' }}>
            <h2 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '20px', transition: 'color 0.3s ease' }}>Top 5 Busiest Departments</h2>
            <button style={styles.reportBtn} onClick={() => alert('Feature coming soon: Download PDF Report')}>📄 Download Full Report</button>
          </div>
          
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ backgroundColor: 'var(--bg-primary)', transition: 'background-color 0.3s ease' }}>
                <th style={styles.th}>Hospital Name</th>
                <th style={styles.th}>Department</th>
                <th style={styles.th}>Active Patients</th>
                <th style={styles.th}>Capacity</th>
                <th style={styles.th}>Status</th>
              </tr>
            </thead>
            <tbody>
              {stats.busiest_hospitals.map((h, i) => {
                const loadPct = (h.patients / h.capacity) * 100;
                return (
                  <tr key={i} style={{ borderBottom: '1px solid var(--border-color)', transition: 'border-color 0.3s ease' }}>
                    <td style={{...styles.td, fontWeight: 'bold'}}>{h.hospital}</td>
                    <td style={styles.td}>{h.department}</td>
                    <td style={styles.td}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span>{h.patients}</span>
                        <div style={{ width: '60px', height: '6px', backgroundColor: 'var(--bg-primary)', borderRadius: '3px', transition: 'background-color 0.3s ease' }}>
                          <div style={{ width: `${Math.min(loadPct, 100)}%`, height: '100%', backgroundColor: loadPct > 90 ? '#dc3545' : 'var(--primary-blue)', borderRadius: '3px', transition: 'background-color 0.3s ease' }}></div>
                        </div>
                      </div>
                    </td>
                    <td style={styles.td}>{h.capacity}</td>
                    <td style={styles.td}>
                      <span style={{
                        padding: '4px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: 'bold',
                        backgroundColor: h.status === 'full' ? '#ffebee' : h.status === 'busy' ? '#fff9c4' : '#e8f5e9',
                        color: h.status === 'full' ? '#c62828' : h.status === 'busy' ? '#f57f17' : '#2e7d32'
                      }}>
                        {h.status.toUpperCase()}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {stats.busiest_hospitals.length === 0 && (
                <tr><td colSpan="5" style={{ textAlign: 'center', padding: '20px', color: 'var(--text-secondary)' }}>No data available</td></tr>
              )}
            </tbody>
          </table>
        </div>

      </div>
    </div>
  );
};

const styles = {
  page: { backgroundColor: 'var(--bg-primary)', minHeight: '100vh', fontFamily: '"Segoe UI", Roboto, sans-serif', transition: 'background-color 0.3s ease' },
  container: { maxWidth: '1000px', margin: '0 auto', padding: '40px 20px' },
  card: { backgroundColor: 'var(--bg-card)', borderRadius: '12px', boxShadow: 'var(--card-shadow)', padding: '30px', border: '1px solid var(--border-color)', transition: 'all 0.3s ease' },
  kpiCard: { backgroundColor: 'var(--bg-card)', borderRadius: '12px', boxShadow: 'var(--card-shadow)', padding: '25px', display: 'flex', alignItems: 'center', gap: '20px', borderLeft: '4px solid var(--primary-blue)', borderTop: '1px solid var(--border-color)', borderRight: '1px solid var(--border-color)', borderBottom: '1px solid var(--border-color)', transition: 'all 0.3s ease' },
  kpiIcon: { fontSize: '40px' },
  kpiLabel: { margin: '0 0 5px 0', fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 'bold', transition: 'color 0.3s ease' },
  kpiValue: { margin: 0, fontSize: '32px', color: 'var(--text-primary)', transition: 'color 0.3s ease' },
  th: { padding: '15px', color: 'var(--text-secondary)', fontSize: '13px', fontWeight: 'bold', borderBottom: '2px solid var(--border-color)', transition: 'all 0.3s ease' },
  td: { padding: '15px', color: 'var(--text-primary)', fontSize: '14px', transition: 'color 0.3s ease' },
  reportBtn: { backgroundColor: 'var(--primary-green)', color: '#fff', border: 'none', padding: '8px 15px', borderRadius: '6px', fontSize: '13px', fontWeight: 'bold', cursor: 'pointer', transition: 'background-color 0.3s ease' }
};

export default AdminDashboard;
