import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';

const Navbar = () => {
  const [theme, setTheme] = useState(localStorage.getItem('theme') || 'light');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prevTheme => (prevTheme === 'light' ? 'dark' : 'light'));
  };

  const navStyle = {
    backgroundColor: 'var(--bg-card)',
    borderBottom: '1px solid var(--border-color)',
    padding: '15px 30px',
    color: 'var(--text-primary)',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    boxShadow: 'var(--card-shadow)',
    fontFamily: '"Segoe UI", Roboto, sans-serif',
    transition: 'background-color 0.3s ease, border-color 0.3s ease, color 0.3s ease'
  };

  const logoStyle = {
    margin: 0,
    fontSize: '22px',
    fontWeight: 'bold',
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    textDecoration: 'none',
    color: 'var(--primary-blue)',
    transition: 'color 0.3s ease'
  };

  const linkStyle = {
    color: 'var(--text-secondary)',
    textDecoration: 'none',
    fontSize: '14px',
    fontWeight: '600',
    marginLeft: '20px',
    transition: 'color 0.2s ease',
  };

  const toggleBtnStyle = {
    background: 'none',
    border: '1px solid var(--border-color)',
    borderRadius: '20px',
    padding: '5px 12px',
    cursor: 'pointer',
    fontSize: '16px',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    marginLeft: '20px',
    color: 'var(--text-primary)',
    transition: 'all 0.2s ease',
    outline: 'none',
    backgroundColor: 'var(--bg-primary)'
  };

  return (
    <nav style={navStyle}>
      <Link to="/" style={logoStyle}>
        <span>🏥</span> Smart Hospital Triage
      </Link>
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <Link to="/search" style={linkStyle} onMouseEnter={(e) => e.target.style.color = 'var(--primary-blue)'} onMouseLeave={(e) => e.target.style.color = 'var(--text-secondary)'}>Find Hospital</Link>
        <Link to="/login" style={linkStyle} onMouseEnter={(e) => e.target.style.color = 'var(--primary-blue)'} onMouseLeave={(e) => e.target.style.color = 'var(--text-secondary)'}>Staff Login</Link>
        <Link to="/dashboard" style={linkStyle} onMouseEnter={(e) => e.target.style.color = 'var(--primary-blue)'} onMouseLeave={(e) => e.target.style.color = 'var(--text-secondary)'}>Dashboard</Link>
        <Link to="/admin" style={linkStyle} onMouseEnter={(e) => e.target.style.color = 'var(--primary-blue)'} onMouseLeave={(e) => e.target.style.color = 'var(--text-secondary)'}>Admin Reports</Link>
        
        <button 
          onClick={toggleTheme} 
          style={toggleBtnStyle}
          title="Toggle Dark/Light Mode"
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = 'scale(1.05)';
            e.currentTarget.style.borderColor = 'var(--primary-blue)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = 'scale(1)';
            e.currentTarget.style.borderColor = 'var(--border-color)';
          }}
        >
          {theme === 'light' ? '🌙 Dark' : '☀️ Light'}
        </button>
      </div>
    </nav>
  );
};

export default Navbar;

