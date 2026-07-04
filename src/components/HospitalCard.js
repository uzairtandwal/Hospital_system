import React from 'react';

const HospitalCard = ({ name, status, waitTime, city, caseType }) => {
  const getStatusColor = () => {
    switch (status.toLowerCase()) {
      case 'available': return '#28a745'; // Green
      case 'busy': return '#ffc107';      // Yellow
      case 'full': return '#dc3545';      // Red
      default: return '#6c757d';
    }
  };

  const statusColor = getStatusColor();

  const cardStyle = {
    backgroundColor: '#fff',
    borderLeft: `8px solid ${statusColor}`,
    borderRadius: '8px',
    boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
    padding: '20px',
    margin: '15px 0',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    textAlign: 'left',
  };

  const infoStyle = {
    flex: 1,
  };

  const badgeStyle = {
    display: 'inline-block',
    padding: '4px 12px',
    borderRadius: '20px',
    backgroundColor: statusColor,
    color: status === 'busy' ? '#333' : '#fff',
    fontSize: '12px',
    fontWeight: 'bold',
    textTransform: 'uppercase',
    marginBottom: '8px',
  };

  const nameStyle = {
    margin: '0 0 5px 0',
    color: '#333',
    fontSize: '20px',
  };

  const waitTimeStyle = {
    color: '#666',
    fontSize: '14px',
  };

  const navButtonStyle = {
    padding: '10px 20px',
    backgroundColor: status === 'full' ? '#ccc' : '#0056b3',
    color: 'white',
    border: 'none',
    borderRadius: '5px',
    cursor: status === 'full' ? 'not-allowed' : 'pointer',
    fontWeight: 'bold',
    transition: 'background-color 0.2s',
  };

  return (
    <div style={cardStyle}>
      <div style={infoStyle}>
        <span style={badgeStyle}>{status}</span>
        <h3 style={nameStyle}>{name}</h3>
        <p style={waitTimeStyle}>
          <strong>Wait Time:</strong> {status === 'full' ? 'N/A' : `${waitTime} mins`} | <strong>City:</strong> {city}
        </p>
      </div>
      <div>
        <button 
          style={navButtonStyle}
          disabled={status === 'full'}
          title={status === 'full' ? 'Hospital is full' : 'Navigate to hospital'}
        >
          Navigate
        </button>
      </div>
    </div>
  );
};

export default HospitalCard;
