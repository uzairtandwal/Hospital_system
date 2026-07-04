import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import PatientSearch from './pages/PatientSearch';
import StaffDashboard from './pages/StaffDashboard';
import AdminDashboard from './pages/AdminDashboard';
import VoiceAssistant from './components/VoiceAssistant';
import AIChatbot from './components/AIChatbot';
import './App.css';

function App() {
  return (
    <Router>
      <div className="App">
        <Routes>
          {/* Default Page: Patient Search */}
          <Route path="/" element={<PatientSearch />} />
          
          <Route path="/search" element={<PatientSearch />} />
          <Route path="/login" element={<Login />} />
          <Route path="/dashboard" element={<StaffDashboard />} />
          <Route path="/admin" element={<AdminDashboard />} />
          
          {/* Fallback to home */}
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
        <VoiceAssistant />
        <AIChatbot />
      </div>
    </Router>
  );
}

export default App;
