import React, { useState, useEffect, useRef } from 'react';

const API = 'http://localhost:8000/api';

const AIChatbot = ({ onSelectDepartment }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [lastRecommendation, setLastRecommendation] = useState(null);
  const [messages, setMessages] = useState([
    { text: "Assalam-o-Alaikum! Main AI Triage Doctor hoon. Aapka kya haal hai? Apni bimari ya symptoms batayein taake main aapki madad kar sakoon.", isBot: true }
  ]);
  const [inputValue, setInputValue] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const chatEndRef = useRef(null);

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  // Pre-load voices on component mount to resolve Chrome async loading issue
  useEffect(() => {
    if (window.speechSynthesis) {
      const load = () => { window.speechSynthesis.getVoices(); };
      load();
      window.speechSynthesis.onvoiceschanged = load;
    }
  }, []);

  // Text to Speech
  const speakText = (text) => {
    if (!window.speechSynthesis) return;
    
    // Clear any stuck speech synthesis queue
    window.speechSynthesis.cancel(); 
    
    const stringText = String(text);
    // Remove formatting and clean for speech
    let cleanText = stringText.replace(/[✅⚠️❌🤖🗺️🚑🏥🎫📝👨‍⚕️⏰💰📞🚨]/g, '');
    cleanText = cleanText.replace(/\*\*/g, '').replace(/\*/g, '').replace(/\|/g, ',');
    
    if (!cleanText.trim()) return;
    
    const utterance = new SpeechSynthesisUtterance(cleanText);
    
    // Detect Language: Urdu Script OR Roman Urdu patterns
    const hasUrdu = /[\u0600-\u06FF]/.test(stringText) || /hoon|hai|mein|aap|ko|gayi|hai|kar|rahi|hain|doctor|sehat|queue/i.test(stringText);
    
    const voices = window.speechSynthesis.getVoices();
    let selectedVoice = null;
    
    if (hasUrdu) {
      // Try to find a female Hindi/Urdu voice, then fallback to any Hindi/Urdu voice
      selectedVoice = voices.find(v => (v.lang.startsWith('hi') || v.lang.startsWith('ur')) && 
        (v.name.toLowerCase().includes('female') || v.name.toLowerCase().includes('google') || v.name.toLowerCase().includes('sangeeta')));
      
      if (!selectedVoice) {
        selectedVoice = voices.find(v => v.lang.startsWith('hi') || v.lang.startsWith('ur'));
      }
    } else {
      // Find English voice
      selectedVoice = voices.find(v => v.lang.startsWith('en') && 
        (v.name.toLowerCase().includes('female') || v.name.toLowerCase().includes('zira') || v.name.toLowerCase().includes('google')));
      
      if (!selectedVoice) {
        selectedVoice = voices.find(v => v.lang.startsWith('en'));
      }
    }
    
    // Set custom voice and lang only if matched, otherwise let browser use default fallback to prevent freezing
    if (selectedVoice) {
      utterance.voice = selectedVoice;
      utterance.lang = selectedVoice.lang;
    }
    
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = (e) => {
      console.error("SpeechSynthesis error:", e);
      setIsSpeaking(false);
    };
    
    // Delay speak by 100ms to allow cancel() to clean up browser audio queue completely
    setTimeout(() => {
      window.speechSynthesis.speak(utterance);
    }, 100);
  };

  const startListening = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Aapka browser Speech Recognition ko support nahi karta.");
      return;
    }
    if (window.speechSynthesis) window.speechSynthesis.cancel();

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.lang = 'ur-PK'; 
    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (event) => {
      const speechToText = event.results[0][0].transcript;
      setInputValue(speechToText);
      setIsListening(false);
      handleSend(speechToText);
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);
    recognition.start();
  };

  const stopSpeaking = () => {
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  };

  const handleSend = async (textToSend = inputValue) => {
    const text = String(textToSend).trim();
    if (!text) return;

    if (window.speechSynthesis) window.speechSynthesis.cancel();

    // 1. Add current message to state immediately
    const newUserMsg = { text, isBot: false };
    setMessages(prev => [...prev, newUserMsg]);
    setInputValue('');

    const botLoadingMessage = { text: "AI is thinking...", isBot: true, isLoading: true };
    setMessages(prev => [...prev, botLoadingMessage]);

    try {
      // 2. IMPORTANT: Pass chat history INCLUDING the new message
      const historyForBackend = messages.map(m => ({
        text: String(m.text),
        isBot: m.isBot,
        predicted_department: m.predicted_department
      }));
      historyForBackend.push(newUserMsg);

      const res = await fetch(`${API}/triage/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          symptoms: text,
          history: historyForBackend 
        })
      });
      const data = await res.json();
      
      setMessages(prev => prev.filter(m => !m.isLoading));

      let displayReply = String(data.reply || "Main sun rahi hoon.");
      let voiceText = "";
      
      const voiceMatch = displayReply.match(/\[VOICE\]([\s\S]*?)\[\/VOICE\]/);
      if (voiceMatch) {
        voiceText = voiceMatch[1].trim();
        displayReply = displayReply.replace(/\[VOICE\][\s\S]*?\[\/VOICE\]/, '').trim();
      } else {
        voiceText = displayReply; // Fallback if tags missing
      }

      if (data.type === "triage" && data.predicted_department && data.department_id) {
        setLastRecommendation({ id: data.department_id, name: data.predicted_department });
        
        setMessages(prev => [...prev, { 
          text: displayReply, 
          isBot: true, 
          predicted_department: data.predicted_department 
        }]);
        speakText(voiceText);

        window.dispatchEvent(new CustomEvent('ai-select-department', {
          detail: { 
            departments: [data.predicted_department], 
            emergency: displayReply.toUpperCase().includes('URGENT') || displayReply.includes('EMERGENCY')
          }
        }));

        if (onSelectDepartment) onSelectDepartment(data.department_id);
      } else {
        setMessages(prev => [...prev, { text: displayReply, isBot: true }]);
        speakText(voiceText);
      }
    } catch (err) {
      setMessages(prev => prev.filter(m => !m.isLoading));
      const errorMsg = "Theek hai, main sun rahi hoon. Aap batayein.";
      setMessages(prev => [...prev, { text: errorMsg, isBot: true }]);
      speakText(errorMsg);
    }
  };

  const formatMessageText = (text) => {
    if (typeof text !== 'string') return String(text);
    return text.split('\n').map((line, i) => {
      const formattedLine = line.split(/(\*\*.*?\*\*)/).map((part, j) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return <strong key={j}>{part.slice(2, -2)}</strong>;
        }
        return part;
      });
      return (
        <div key={i} style={{ marginBottom: line.trim() === '' ? '10px' : '4px' }}>
          {line.trim().startsWith('*') || line.trim().startsWith('-') ? (
            <span style={{ marginLeft: '10px' }}>• {formattedLine}</span>
          ) : formattedLine}
        </div>
      );
    });
  };

  return (
    <>
      <div 
        style={{
          position: 'fixed', bottom: '25px', right: '105px', width: '60px', height: '60px',
          borderRadius: '50%', backgroundColor: 'var(--primary-blue)', color: 'white',
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '28px',
          boxShadow: '0 5px 25px rgba(0,0,0,0.2)', cursor: 'pointer', zIndex: 1000, border: '2px solid white'
        }} 
        onClick={() => setIsOpen(!isOpen)}
      >
        {isOpen ? '✕' : '🤖'}
      </div>

      <div style={{
        position: 'fixed', bottom: '95px', right: '25px', width: '380px', height: '500px',
        backgroundColor: 'var(--bg-card)', borderRadius: '16px', boxShadow: 'var(--card-shadow)',
        display: isOpen ? 'flex' : 'none', flexDirection: 'column', overflow: 'hidden',
        zIndex: 1000, border: '1px solid var(--border-color)', fontFamily: 'sans-serif'
      }}>
        <div style={{ padding: '15px 20px', backgroundColor: 'var(--primary-blue)', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontWeight: 'bold', fontSize: '16px' }}>AI Triage Assistant</div>
            <div style={{ fontSize: '12px', opacity: 0.8 }}>Professional Doctor AI</div>
          </div>
          <button onClick={() => setIsOpen(false)} style={{ background: 'none', border: 'none', color: 'white', fontSize: '20px', cursor: 'pointer' }}>✕</button>
        </div>

        <div style={{ flex: 1, padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '15px', backgroundColor: 'var(--bg-primary)' }}>
          {messages.map((m, i) => (
            <div key={i} style={{
              alignSelf: m.isBot ? 'flex-start' : 'flex-end',
              backgroundColor: m.isBot ? 'var(--bg-card)' : 'var(--primary-blue)',
              color: m.isBot ? 'var(--text-primary)' : 'white',
              padding: '10px 15px', borderRadius: m.isBot ? '15px 15px 15px 0' : '15px 15px 0 15px',
              maxWidth: '85%', boxShadow: '0 2px 5px rgba(0,0,0,0.05)', fontSize: '14px', lineHeight: '1.5',
              whiteSpace: 'pre-wrap', border: m.isBot ? '1px solid var(--border-color)' : 'none'
            }}>
              {m.isLoading ? "..." : formatMessageText(m.text)}
            </div>
          ))}
          <div ref={chatEndRef} />
        </div>

        <div style={{ padding: '15px', backgroundColor: 'var(--bg-card)', borderTop: '1px solid var(--border-color)', display: 'flex', gap: '10px', alignItems: 'center' }}>
          <button onClick={startListening} style={{ width: '40px', height: '40px', borderRadius: '50%', backgroundColor: isListening ? '#dc3545' : '#f0f2f5', border: 'none', cursor: 'pointer' }}>
            {isListening ? '●' : '🎤'}
          </button>
          <input 
            style={{ flex: 1, padding: '10px 15px', borderRadius: '25px', border: '1px solid var(--border-color)', outline: 'none' }}
            placeholder="Type here..."
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && handleSend()}
          />
          <button onClick={() => handleSend()} style={{ width: '40px', height: '40px', borderRadius: '50%', backgroundColor: 'var(--primary-blue)', color: 'white', border: 'none', cursor: 'pointer' }}>➤</button>
        </div>
        
        {isSpeaking && (
          <div style={{ padding: '5px 15px', backgroundColor: 'rgba(0,123,255,0.1)', fontSize: '11px', display: 'flex', justifyContent: 'space-between', color: 'var(--primary-blue)' }}>
            <span>Doctor AI is speaking...</span>
            <button onClick={stopSpeaking} style={{ border: 'none', background: 'none', color: '#dc3545', cursor: 'pointer', fontWeight: 'bold' }}>Stop</button>
          </div>
        )}
      </div>
    </>
  );
};

export default AIChatbot;
