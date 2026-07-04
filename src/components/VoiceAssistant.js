import React, { useState, useEffect, useRef } from 'react';
import { Room, RoomEvent } from 'livekit-client';

const API = 'http://localhost:8000/api';

const VoiceAssistant = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [room, setRoom] = useState(null);
  const [connectionStatus, setConnectionStatus] = useState('disconnected'); // 'disconnected' | 'connecting' | 'connected' | 'error'
  const [isAgentSpeaking, setIsAgentSpeaking] = useState(false);
  const [isEmergency, setIsEmergency] = useState(false);
  const [recommendation, setRecommendation] = useState(null);
  const [ambulanceInfo, setAmbulanceInfo] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  
  // Text Chat State
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');

  const audioContainerRef = useRef(null);
  const chatEndRef = useRef(null);

  // Auto-scroll chat area
  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  // Clean up on component unmount
  useEffect(() => {
    return () => {
      if (room) {
        room.disconnect();
      }
    };
  }, [room]);

  const startCall = async () => {
    setConnectionStatus('connecting');
    setErrorMessage('');
    setIsEmergency(false);
    setRecommendation(null);
    setAmbulanceInfo(null);
    setMessages([
      { text: "Assalam-o-Alaikum! Main AI Triage Doctor hoon. Aap bol kar ya likh kar apni bimari ke baare mein bata sakte hain.", isBot: true }
    ]);

    try {
      // 1. Fetch token and LiveKit URL from Django backend
      const res = await fetch(`${API}/livekit-token/`);
      if (!res.ok) {
        throw new Error('Backend token generation failed');
      }
      const data = await res.json();
      const { token, url } = data;

      // 2. Initialize LiveKit Room
      const r = new Room({
        publishDefaults: {
          audioPreset: { maxBitrate: 20000 },
        },
      });

      // 3. Set up track subscription handlers
      r.on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
        if (track.kind === 'audio') {
          // Play the audio track by attaching it
          const element = track.attach();
          if (audioContainerRef.current) {
            audioContainerRef.current.appendChild(element);
          }
        }
      });

      r.on(RoomEvent.TrackUnsubscribed, (track, publication, participant) => {
        if (track.kind === 'audio') {
          track.detach();
        }
      });

      // 4. Set up speaking indicators
      r.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
        const agentIsSpeaking = speakers.some(s => 
          s.identity.startsWith('agent') || 
          s.identity.includes('voice') || 
          s.identity.includes('assistant') ||
          s.identity.includes('hospital-agent')
        );
        setIsAgentSpeaking(agentIsSpeaking);
      });

      // 5. Data Channel listener for UI integration and chat replies
      r.on(RoomEvent.DataReceived, (payload, participant, blockKind, topic) => {
        try {
          const text = new TextDecoder().decode(payload);
          const data = JSON.parse(text);
          console.log("Received LiveKit data packet:", data);

          if (data.action === 'select_department') {
            const { departments, emergency } = data;
            setRecommendation(departments);
            setIsEmergency(emergency);

            // Dispatch global event for PatientSearch.js and other pages
            const selectEvent = new CustomEvent('ai-select-department', {
              detail: { departments, emergency }
            });
            window.dispatchEvent(selectEvent);
          } else if (data.action === 'dispatch_ambulance') {
            const { location, is_conscious, is_breathing } = data;
            setAmbulanceInfo({ location, is_conscious, is_breathing });
            
            // Dispatch global event for ambulance status
            const ambEvent = new CustomEvent('ai-dispatch-ambulance', {
              detail: { location, is_conscious, is_breathing }
            });
            window.dispatchEvent(ambEvent);
          } else if (data.action === 'chat_message') {
            setMessages(prev => [...prev, { text: data.text, isBot: true }]);
          }
        } catch (err) {
          console.error("Failed to parse data packet:", err);
        }
      });

      r.on(RoomEvent.Disconnected, () => {
        setConnectionStatus('disconnected');
        setRoom(null);
        setIsAgentSpeaking(false);
      });

      // 5. Connect to room and publish local microphone
      await r.connect(url, token);
      await r.localParticipant.setMicrophoneEnabled(true);

      setRoom(r);
      setConnectionStatus('connected');
    } catch (err) {
      console.error('Failed to connect to LiveKit voice assistant:', err);
      setConnectionStatus('error');
      setErrorMessage(err.message || 'Connection failed. Please check microphone permissions.');
    }
  };

  const endCall = async () => {
    if (room) {
      await room.disconnect();
    }
    setConnectionStatus('disconnected');
    setIsAgentSpeaking(false);
  };

  const sendTextMessage = async () => {
    const text = inputValue.trim();
    if (!text || !room) return;

    // Add user message to chat history locally
    setMessages(prev => [...prev, { text, isBot: false }]);
    setInputValue('');

    // Publish chat message over LiveKit data channel
    const payload = JSON.stringify({
      action: 'chat_message',
      text
    });
    
    try {
      const data = new TextEncoder().encode(payload);
      await room.localParticipant.publishData(data, { reliable: true });
    } catch (err) {
      console.error("Failed to send text message:", err);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter') {
      sendTextMessage();
    }
  };

  const styles = {
    floatingBtn: {
      position: 'fixed',
      bottom: '25px',
      right: '25px',
      width: '65px',
      height: '65px',
      borderRadius: '50%',
      backgroundColor: isEmergency ? '#dc3545' : 'var(--primary-blue, #007bff)',
      color: 'white',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontSize: '28px',
      boxShadow: isEmergency ? '0 0 20px rgba(220, 53, 69, 0.6)' : '0 5px 25px rgba(0,0,0,0.2)',
      cursor: 'pointer',
      zIndex: 9999,
      border: '3px solid white',
      transition: 'all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
      animation: connectionStatus === 'connected' ? 'pulse-green 1.5s infinite' : 'none',
      outline: 'none',
    },
    panel: {
      position: 'fixed',
      bottom: '100px',
      right: '25px',
      width: '390px',
      height: '520px',
      backgroundColor: 'var(--bg-card, #ffffff)',
      borderRadius: '20px',
      boxShadow: '0 10px 40px rgba(0,0,0,0.15)',
      display: isOpen ? 'flex' : 'none',
      flexDirection: 'column',
      overflow: 'hidden',
      zIndex: 9999,
      border: isEmergency ? '2px solid #dc3545' : '1px solid var(--border-color, #e2e8f0)',
      fontFamily: '"Segoe UI", Roboto, Helvetica, sans-serif',
      transition: 'all 0.3s ease',
    },
    header: {
      background: isEmergency 
        ? 'linear-gradient(135deg, #dc3545, #bd2130)' 
        : 'linear-gradient(135deg, var(--primary-blue, #007bff), #0056b3)',
      color: 'white',
      padding: '15px 20px',
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      borderBottom: '1px solid rgba(0,0,0,0.05)',
    },
    title: {
      margin: 0,
      fontSize: '16px',
      fontWeight: 'bold',
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
    },
    subtitle: {
      margin: '2px 0 0 0',
      fontSize: '11px',
      opacity: 0.85,
    },
    body: {
      flex: 1,
      display: 'flex',
      flexDirection: 'column',
      backgroundColor: 'var(--bg-primary, #f8fafc)',
      overflow: 'hidden',
    },
    visualizerBox: {
      width: '100%',
      height: '140px',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '15px',
      padding: '20px 0',
    },
    miniWaveBox: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '4px',
      height: '35px',
    },
    statusText: {
      fontSize: '14px',
      fontWeight: '600',
      color: 'var(--text-primary, #1e293b)',
      textAlign: 'center',
      margin: 0,
    },
    detailsBox: {
      margin: '10px 15px',
      backgroundColor: '#f1f5f9',
      padding: '12px 16px',
      borderRadius: '12px',
      fontSize: '13px',
      color: '#475569',
      lineHeight: '1.5',
    },
    chatArea: {
      flex: 1,
      padding: '15px',
      overflowY: 'auto',
      display: 'flex',
      flexDirection: 'column',
      gap: '12px',
      borderTop: '1px solid var(--border-color, #e2e8f0)',
    },
    botBubble: {
      backgroundColor: '#f1f5f9',
      color: '#1e293b',
      padding: '10px 14px',
      borderRadius: '14px 14px 14px 2px',
      maxWidth: '85%',
      fontSize: '13px',
      lineHeight: '1.4',
      alignSelf: 'flex-start',
      boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
      whiteSpace: 'pre-line',
    },
    userBubble: {
      backgroundColor: 'var(--primary-blue, #007bff)',
      color: 'white',
      padding: '10px 14px',
      borderRadius: '14px 14px 2px 14px',
      maxWidth: '85%',
      fontSize: '13px',
      lineHeight: '1.4',
      alignSelf: 'flex-end',
      boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
    },
    footer: {
      padding: '10px 15px',
      borderTop: '1px solid var(--border-color, #e2e8f0)',
      backgroundColor: 'var(--bg-card, #ffffff)',
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
    },
    chatInput: {
      flex: 1,
      padding: '10px 14px',
      borderRadius: '20px',
      border: '1px solid var(--border-color, #cbd5e1)',
      backgroundColor: 'var(--input-bg, #ffffff)',
      color: 'var(--text-primary, #0f172a)',
      fontSize: '13.5px',
      outline: 'none',
    },
    sendBtn: {
      width: '36px',
      height: '36px',
      borderRadius: '50%',
      border: 'none',
      backgroundColor: 'var(--primary-blue, #007bff)',
      color: 'white',
      cursor: 'pointer',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontSize: '16px',
      boxShadow: '0 2px 5px rgba(0,0,0,0.1)',
      outline: 'none',
    },
    callControls: {
      display: 'flex',
      justifyContent: 'center',
      width: '100%',
      padding: '20px 0',
    },
    startBtn: {
      backgroundColor: '#10b981',
      color: 'white',
      border: 'none',
      borderRadius: '50px',
      padding: '12px 30px',
      fontSize: '14px',
      fontWeight: 'bold',
      cursor: 'pointer',
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)',
      transition: 'all 0.2s ease',
    },
  };

  return (
    <>
      {/* Floating global assistant button */}
      <button 
        style={styles.floatingBtn}
        onClick={() => setIsOpen(!isOpen)}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'scale(1.1)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'scale(1)';
        }}
      >
        {isEmergency ? '🚨' : connectionStatus === 'connected' ? '📞' : '🎙️'}
      </button>

      {/* Connection Panel */}
      <div style={styles.panel}>
        <div style={styles.header}>
          <div>
            <h4 style={styles.title}>
              <span>🤖</span> AI Voice Doctor
            </h4>
            <p style={styles.subtitle}>Triage, Guidance & Registration</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {connectionStatus === 'connected' && (
              <button 
                onClick={endCall}
                style={{ 
                  background: '#ef4444', border: 'none', color: 'white', 
                  padding: '5px 12px', borderRadius: '15px', fontSize: '11px', 
                  cursor: 'pointer', fontWeight: 'bold' 
                }}
              >
                🔴 End
              </button>
            )}
            <button 
              style={{ background: 'none', border: 'none', color: 'white', fontSize: '20px', cursor: 'pointer', outline: 'none' }}
              onClick={() => setIsOpen(false)}
            >
              ✕
            </button>
          </div>
        </div>

        <div style={styles.body}>
          {connectionStatus !== 'connected' ? (
            // Startup View
            <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'center', alignItems: 'center', padding: '20px' }}>
              <div style={styles.visualizerBox}>
                <div style={{
                  width: '90px', height: '90px', borderRadius: '50%',
                  border: '3px dashed #cbd5e1', display: 'flex', alignItems: 'center',
                  justifyContent: 'center', fontSize: '36px', backgroundColor: '#f8fafc'
                }}>
                  🎙️
                </div>
                {connectionStatus === 'connecting' ? (
                  <p style={styles.statusText}>Connecting to LiveKit Agent...</p>
                ) : connectionStatus === 'error' ? (
                  <p style={{ ...styles.statusText, color: '#ef4444' }}>Error: {errorMessage}</p>
                ) : (
                  <p style={styles.statusText}>Start Live Call to consult AI Doctor</p>
                )}
              </div>

              <div style={{ 
                margin: '10px 15px 30px 15px', backgroundColor: 'rgba(0,123,255,0.05)', 
                border: '1px solid rgba(0,123,255,0.1)', padding: '14px', borderRadius: '12px',
                fontSize: '13px', color: '#475569', lineHeight: '1.5', textAlign: 'center' 
              }}>
                Aap bol kar ya likh kar consult kar sakte hain. Boliye aur real-time triage guidance hasil karein.
              </div>

              <div style={styles.callControls}>
                <button 
                  style={styles.startBtn}
                  onClick={startCall}
                  disabled={connectionStatus === 'connecting'}
                  onMouseEnter={(e) => e.currentTarget.style.transform = 'translateY(-2px)'}
                  onMouseLeave={(e) => e.currentTarget.style.transform = 'translateY(0)'}
                >
                  📞 {connectionStatus === 'connecting' ? 'Connecting...' : 'Start Live Call'}
                </button>
              </div>
            </div>
          ) : (
            // Connected Active Triage & Chat View
            <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
              {/* Mini visualizer header */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 15px', backgroundColor: '#f1f5f9' }}>
                <div style={styles.miniWaveBox}>
                  <div style={{
                    animation: isAgentSpeaking ? 'wave-pulse 1.2s infinite ease-in-out' : 'wave-static 2s infinite',
                    width: '3px', height: '12px', borderRadius: '1.5px',
                    backgroundColor: isEmergency ? '#ef4444' : 'var(--primary-blue, #007bff)'
                  }}></div>
                  <div style={{
                    animation: isAgentSpeaking ? 'wave-pulse 1s infinite ease-in-out 0.2s' : 'wave-static 2s infinite',
                    width: '3px', height: '18px', borderRadius: '1.5px',
                    backgroundColor: '#10b981'
                  }}></div>
                  <div style={{
                    animation: isAgentSpeaking ? 'wave-pulse 0.8s infinite ease-in-out 0.4s' : 'wave-static 2s infinite',
                    width: '3px', height: '24px', borderRadius: '1.5px',
                    backgroundColor: isEmergency ? '#ef4444' : 'var(--primary-blue, #007bff)'
                  }}></div>
                  <div style={{
                    animation: isAgentSpeaking ? 'wave-pulse 1s infinite ease-in-out 0.6s' : 'wave-static 2s infinite',
                    width: '3px', height: '18px', borderRadius: '1.5px',
                    backgroundColor: '#10b981'
                  }}></div>
                  <div style={{
                    animation: isAgentSpeaking ? 'wave-pulse 1.2s infinite ease-in-out 0.8s' : 'wave-static 2s infinite',
                    width: '3px', height: '12px', borderRadius: '1.5px',
                    backgroundColor: isEmergency ? '#ef4444' : 'var(--primary-blue, #007bff)'
                  }}></div>
                </div>
                <span style={{ fontSize: '11px', fontWeight: 'bold', color: isAgentSpeaking ? '#10b981' : '#64748b' }}>
                  {isEmergency ? '🚨 Emergency Mode Active' : isAgentSpeaking ? '🔊 Agent Speaking...' : '🎙️ Agent Listening...'}
                </span>
              </div>

              {/* Triage recommendations banner if active */}
              {(recommendation || ambulanceInfo) && (
                <div style={styles.detailsBox}>
                  {isEmergency && (
                    <div style={{ color: '#dc3545', fontWeight: 'bold', marginBottom: '3px', fontSize: '12px' }}>
                      🚨 Critical: Foran check-up ki zaroorat hai!
                    </div>
                  )}
                  {recommendation && (
                    <div style={{ fontSize: '12px' }}>
                      <strong>Department:</strong> {recommendation.join(' & ')}
                    </div>
                  )}
                  {ambulanceInfo && (
                    <div style={{ marginTop: '3px', borderTop: '1px dashed #cbd5e1', paddingTop: '3px', fontSize: '12px' }}>
                      <strong>Ambulance Requested:</strong> Location: {ambulanceInfo.location}
                    </div>
                  )}
                </div>
              )}

              {/* Chat history */}
              <div style={styles.chatArea}>
                {messages.map((m, idx) => (
                  <div 
                    key={idx} 
                    style={m.isBot ? styles.botBubble : styles.userBubble}
                  >
                    {m.text}
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>

              {/* Input Chat footer */}
              <div style={styles.footer}>
                <input
                  type="text"
                  placeholder="Ask a question or type symptom..."
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyPress={handleKeyPress}
                  style={styles.chatInput}
                />
                <button
                  onClick={sendTextMessage}
                  style={styles.sendBtn}
                >
                  ✈️
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Dynamic DOM Container for LiveKit WebRTC Audio Players */}
      <div ref={audioContainerRef} style={{ position: 'absolute', width: 0, height: 0, opacity: 0, overflow: 'hidden' }} id="lk-audio-container" />

      {/* Global CSS for voice wave keyframes & pulse effects */}
      <style>{`
        @keyframes wave-pulse {
          0% { transform: scaleY(0.3); }
          50% { transform: scaleY(1.0); }
          100% { transform: scaleY(0.3); }
        }
        @keyframes wave-static {
          0% { transform: scaleY(0.4); opacity: 0.8; }
          50% { transform: scaleY(0.5); opacity: 0.6; }
          100% { transform: scaleY(0.4); opacity: 0.8; }
        }
        @keyframes pulse-green {
          0% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.5); }
          70% { box-shadow: 0 0 0 15px rgba(16, 185, 129, 0); }
          100% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0); }
        }
      `}</style>
    </>
  );
};

export default VoiceAssistant;
