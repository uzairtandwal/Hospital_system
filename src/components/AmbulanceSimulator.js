import React, { useState, useEffect, useRef } from 'react';

// Helper to interpolate position and heading angle along a polyline path
const interpolatePath = (coords, t, fallbackStart, fallbackEnd) => {
  if (!coords || coords.length === 0) {
    // Fallback: straight line linear interpolation
    const lat = fallbackStart[0] + t * (fallbackEnd[0] - fallbackStart[0]);
    const lng = fallbackStart[1] + t * (fallbackEnd[1] - fallbackStart[1]);
    const dy = fallbackEnd[0] - fallbackStart[0];
    const dx = fallbackEnd[1] - fallbackStart[1];
    const angle = Math.atan2(dy, dx) * 180 / Math.PI;
    return { pos: [lat, lng], angle };
  }
  
  if (coords.length === 1) {
    return { pos: coords[0], angle: 0 };
  }

  const exactIndex = t * (coords.length - 1);
  const index = Math.floor(exactIndex);
  const fraction = exactIndex - index;

  if (index >= coords.length - 1) {
    const p1 = coords[coords.length - 2];
    const p2 = coords[coords.length - 1];
    const dy = p2[0] - p1[0];
    const dx = p2[1] - p1[1];
    const angle = Math.atan2(dy, dx) * 180 / Math.PI;
    return { pos: p2, angle };
  }

  const p1 = coords[index];
  const p2 = coords[index + 1];

  const lat = p1[0] + fraction * (p2[0] - p1[0]);
  const lng = p1[1] + fraction * (p2[1] - p1[1]);

  const dy = p2[0] - p1[0];
  const dx = p2[1] - p1[1];
  const angle = Math.atan2(dy, dx) * 180 / Math.PI;

  return { pos: [lat, lng], angle };
};

const AmbulanceSimulator = ({ hospital, onClose }) => {
  let hospitalName = typeof hospital === 'string' ? hospital : (hospital?.name || '');
  if (!hospitalName || hospitalName === 'undefined') {
    hospitalName = 'Hospital';
  }
  let hospitalDistrict = typeof hospital === 'object' ? (hospital?.district || '') : '';
  if (!hospitalDistrict || hospitalDistrict === 'undefined') {
    hospitalDistrict = 'Pakistan';
  }

  const [eta, setEta] = useState(15);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('Dispatching Emergency Ambulance...');
  const [isMuted, setIsMuted] = useState(false);
  const [gpsCoordinates, setGpsCoordinates] = useState(null);
  const [gpsStatus, setGpsStatus] = useState('requesting'); // 'requesting', 'acquired', 'denied', 'unsupported'
  const [route1Coords, setRoute1Coords] = useState([]);
  const [route2Coords, setRoute2Coords] = useState([]);
  const [hubCoordinates, setHubCoordinates] = useState(null);
  const [hospitalCoordinates, setHospitalCoordinates] = useState(null);

  // Geocode Hospital and Rescue 1122 office dynamically
  useEffect(() => {
    if (!hospital) return;
    const name = typeof hospital === 'string' ? hospital : (hospital.name || '');
    const district = typeof hospital === 'object' ? (hospital.district || '') : '';

    const geocode = async () => {
      // 1. Geocode Hospital
      let hospLat = null;
      let hospLng = null;
      try {
        const query = `${name}, ${district}, Pakistan`;
        const res = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=1`);
        const data = await res.json();
        if (data && data.length > 0) {
          hospLat = parseFloat(data[0].lat);
          hospLng = parseFloat(data[0].lon);
        } else {
          // Retry with just name and country
          const fallbackQuery = `${name}, Pakistan`;
          const resFallback = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(fallbackQuery)}&format=json&limit=1`);
          const dataFallback = await resFallback.json();
          if (dataFallback && dataFallback.length > 0) {
            hospLat = parseFloat(dataFallback[0].lat);
            hospLng = parseFloat(dataFallback[0].lon);
          }
        }
      } catch (err) {
        console.warn("Failed to geocode hospital:", err);
      }

      // 2. Geocode Rescue 1122 office in that district
      let hubLat = null;
      let hubLng = null;
      try {
        const query = `Rescue 1122, ${district}, Pakistan`;
        const res = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=1`);
        const data = await res.json();
        if (data && data.length > 0) {
          hubLat = parseFloat(data[0].lat);
          hubLng = parseFloat(data[0].lon);
        } else {
          const fallbackQuery = `Rescue 1122, ${district}`;
          const resFallback = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(fallbackQuery)}&format=json&limit=1`);
          const dataFallback = await resFallback.json();
          if (dataFallback && dataFallback.length > 0) {
            hubLat = parseFloat(dataFallback[0].lat);
            hubLng = parseFloat(dataFallback[0].lon);
          }
        }
      } catch (err) {
        console.warn("Failed to geocode Rescue 1122 office:", err);
      }

      if (hospLat && hospLng) {
        setHospitalCoordinates({ lat: hospLat, lng: hospLng });
      }
      if (hubLat && hubLng) {
        setHubCoordinates({ lat: hubLat, lng: hubLng });
      }
    };

    geocode();
  }, [hospital]);

  // Request actual Geolocation on mount
  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude } = position.coords;
          setGpsCoordinates({ lat: latitude.toFixed(4), lng: longitude.toFixed(4) });
          setGpsStatus('acquired');
        },
        (error) => {
          console.warn("Geolocation access denied or failed:", error);
          setGpsStatus('denied');
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
      );
    } else {
      setGpsStatus('unsupported');
    }
  }, []);

  // Fetch actual driving routes from OSRM
  useEffect(() => {
    if (!gpsStatus || gpsStatus === 'requesting') return;

    let patLat = 31.5204;
    let patLng = 74.3587;
    if (gpsCoordinates) {
      patLat = parseFloat(gpsCoordinates.lat);
      patLng = parseFloat(gpsCoordinates.lng);
    }
    const patientPos = [patLat, patLng];
    const hubPos = hubCoordinates 
      ? [hubCoordinates.lat, hubCoordinates.lng]
      : [patLat - 0.007, patLng - 0.010];
    const hospitalPos = hospitalCoordinates
      ? [hospitalCoordinates.lat, hospitalCoordinates.lng]
      : [patLat + 0.007, patLng + 0.008];

    const fetchRoutes = async () => {
      try {
        // Fetch Leg 1 (Hub -> Patient)
        const res1 = await fetch(`https://router.project-osrm.org/route/v1/driving/${hubPos[1]},${hubPos[0]};${patientPos[1]},${patientPos[0]}?overview=full&geometries=geojson`);
        const data1 = await res1.json();
        if (data1.code === 'Ok' && data1.routes && data1.routes.length > 0) {
          const coords = data1.routes[0].geometry.coordinates.map(coord => [coord[1], coord[0]]);
          setRoute1Coords(coords);
        }

        // Fetch Leg 2 (Patient -> Hospital)
        const res2 = await fetch(`https://router.project-osrm.org/route/v1/driving/${patientPos[1]},${patientPos[0]};${hospitalPos[1]},${hospitalPos[0]}?overview=full&geometries=geojson`);
        const data2 = await res2.json();
        if (data2.code === 'Ok' && data2.routes && data2.routes.length > 0) {
          const coords = data2.routes[0].geometry.coordinates.map(coord => [coord[1], coord[0]]);
          setRoute2Coords(coords);
        }
      } catch (err) {
        console.warn("Failed to fetch OSRM driving routes. Falling back to straight lines.", err);
      }
    };

    fetchRoutes();
  }, [gpsCoordinates, gpsStatus, hubCoordinates, hospitalCoordinates]);

  // Update Polyline 1 when route1Coords changes
  useEffect(() => {
    if (routeLine1Ref.current && route1Coords.length > 0) {
      routeLine1Ref.current.setLatLngs(route1Coords);
    }
  }, [route1Coords]);

  // Update Polyline 2 when route2Coords changes
  useEffect(() => {
    if (routeLine2Ref.current && route2Coords.length > 0) {
      routeLine2Ref.current.setLatLngs(route2Coords);
    }
  }, [route2Coords]);
  
  const [leafletLoaded, setLeafletLoaded] = useState(false);
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerHubRef = useRef(null);
  const markerPatientRef = useRef(null);
  const markerHospitalRef = useRef(null);
  const markerAmbulanceRef = useRef(null);
  const routeLine1Ref = useRef(null);
  const routeLine2Ref = useRef(null);

  const audioCtxRef = useRef(null);
  const osc1Ref = useRef(null);
  const osc2Ref = useRef(null);
  const gainNodeRef = useRef(null);
  const sirenIntervalRef = useRef(null);

  // Load Leaflet dynamically on mount
  useEffect(() => {
    let link = document.getElementById('leaflet-css');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      link.id = 'leaflet-css';
      document.head.appendChild(link);
    }

    let script = document.getElementById('leaflet-js');
    if (!script) {
      script = document.createElement('script');
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      script.id = 'leaflet-js';
      script.crossOrigin = 'anonymous';
      script.async = true;
      script.onload = () => {
        setLeafletLoaded(true);
      };
      script.onerror = () => {
        console.error("Failed to load Leaflet CDN. Falling back to static map.");
      };
      document.body.appendChild(script);
    } else {
      if (window.L) {
        setLeafletLoaded(true);
      } else {
        const existingOnload = script.onload;
        script.onload = (e) => {
          if (existingOnload) existingOnload(e);
          setLeafletLoaded(true);
        };
      }
    }
  }, []);

  // Initialize Leaflet Map
  useEffect(() => {
    if (!leafletLoaded || !gpsStatus || gpsStatus === 'requesting') return;
    if (!window.L || !mapContainerRef.current) return;

    const L = window.L;

    // Determine positions
    let patLat = 31.5204;
    let patLng = 74.3587;
    if (gpsCoordinates) {
      patLat = parseFloat(gpsCoordinates.lat);
      patLng = parseFloat(gpsCoordinates.lng);
    }

    const patientPos = [patLat, patLng];
    const hubPos = hubCoordinates 
      ? [hubCoordinates.lat, hubCoordinates.lng]
      : [patLat - 0.007, patLng - 0.010];
    const hospitalPos = hospitalCoordinates
      ? [hospitalCoordinates.lat, hospitalCoordinates.lng]
      : [patLat + 0.007, patLng + 0.008];

    // Cleanup existing map if any
    if (mapInstanceRef.current) {
      try {
        mapInstanceRef.current.remove();
      } catch (e) {
        console.warn("Error removing map instance:", e);
      }
      mapInstanceRef.current = null;
    }

    // Double check container to avoid "Map container is already initialized" error
    if (mapContainerRef.current) {
      mapContainerRef.current.innerHTML = '';
      if (mapContainerRef.current._leaflet_id) {
        delete mapContainerRef.current._leaflet_id;
      }
    }

    // Initialize Map
    const map = L.map(mapContainerRef.current, {
      center: patientPos,
      zoom: 14,
      zoomControl: true,
      attributionControl: false
    });
    mapInstanceRef.current = map;

    // Add OpenStreetMap Tile Layer
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19
    }).addTo(map);

    // Custom Icons using DivIcon
    const hubIcon = L.divIcon({
      html: '<div style="font-size: 24px; text-shadow: 0 2px 4px rgba(0,0,0,0.5);">🏢</div>',
      iconSize: [30, 30],
      iconAnchor: [15, 15],
      className: 'leaflet-custom-marker'
    });

    const patientIcon = L.divIcon({
      html: `
        <div style="font-size: 24px; text-shadow: 0 2px 4px rgba(0,0,0,0.5); position: relative; display: flex; align-items: center; justify-content: center;">
          <div style="position: absolute; width: 34px; height: 34px; background: rgba(59, 130, 246, 0.4); border-radius: 50%; animation: patientPulse 1.5s infinite; z-index: -1;"></div>
          📍
        </div>
      `,
      iconSize: [30, 30],
      iconAnchor: [15, 15],
      className: 'leaflet-custom-marker'
    });

    const hospitalIcon = L.divIcon({
      html: `
        <div style="font-size: 24px; text-shadow: 0 2px 4px rgba(0,0,0,0.5); position: relative; display: flex; align-items: center; justify-content: center;">
          <div style="position: absolute; width: 34px; height: 34px; background: rgba(25, 135, 84, 0.4); border-radius: 50%; animation: hospitalPulse 1.5s infinite; z-index: -1;"></div>
          🏥
        </div>
      `,
      iconSize: [30, 30],
      iconAnchor: [15, 15],
      className: 'leaflet-custom-marker'
    });

    const ambulanceIcon = L.divIcon({
      html: `
        <div id="leaflet-ambulance" style="font-size: 30px; filter: drop-shadow(0 4px 6px rgba(0,0,0,0.4)); display: inline-block; transform: scaleX(-1); transition: transform 0.2s ease;">
          🚑
        </div>
      `,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
      className: 'leaflet-custom-marker'
    });

    // Add markers
    const hubMarker = L.marker(hubPos, { icon: hubIcon }).addTo(map).bindPopup("Rescue 1122 Hub");
    const patientMarker = L.marker(patientPos, { icon: patientIcon }).addTo(map).bindPopup("Your Location");
    const hospitalMarker = L.marker(hospitalPos, { icon: hospitalIcon }).addTo(map).bindPopup(hospitalName);
    const ambMarker = L.marker(hubPos, { icon: ambulanceIcon }).addTo(map);

    markerHubRef.current = hubMarker;
    markerPatientRef.current = patientMarker;
    markerHospitalRef.current = hospitalMarker;
    markerAmbulanceRef.current = ambMarker;

    // Draw route lines
    const route1 = L.polyline([hubPos, patientPos], { color: '#dc3545', weight: 4, dashArray: '8, 6', opacity: 0.9 }).addTo(map);
    const route2 = L.polyline([patientPos, hospitalPos], { color: '#0d6efd', weight: 4, dashArray: '8, 6', opacity: 0.5 }).addTo(map);

    routeLine1Ref.current = route1;
    routeLine2Ref.current = route2;

    // Adjust map bounds to fit all nodes nicely
    const bounds = L.latLngBounds([hubPos, patientPos, hospitalPos]);
    map.fitBounds(bounds, { padding: [40, 40] });

    // Force Leaflet to recalculate container size
    setTimeout(() => {
      map.invalidateSize();
    }, 250);

    return () => {
      if (mapInstanceRef.current) {
        try {
          mapInstanceRef.current.remove();
        } catch (e) {}
        mapInstanceRef.current = null;
      }
    };
  }, [leafletLoaded, gpsStatus, gpsCoordinates, hospitalName, hubCoordinates, hospitalCoordinates]);

  // Animate Ambulance along Leaflet Map
  useEffect(() => {
    if (!leafletLoaded || !markerAmbulanceRef.current || !gpsStatus || gpsStatus === 'requesting') return;

    let patLat = 31.5204;
    let patLng = 74.3587;
    if (gpsCoordinates) {
      patLat = parseFloat(gpsCoordinates.lat);
      patLng = parseFloat(gpsCoordinates.lng);
    }

    const patientPos = [patLat, patLng];
    const hubPos = hubCoordinates 
      ? [hubCoordinates.lat, hubCoordinates.lng]
      : [patLat - 0.007, patLng - 0.010];
    const hospitalPos = hospitalCoordinates
      ? [hospitalCoordinates.lat, hospitalCoordinates.lng]
      : [patLat + 0.007, patLng + 0.008];

    let currentPos = [...hubPos];
    let angle = 0;

    if (progress < 50) {
      const t = progress / 50;
      const interp = interpolatePath(route1Coords, t, hubPos, patientPos);
      currentPos = interp.pos;
      angle = interp.angle;

      // Make leg 1 line bright and leg 2 dim
      if (routeLine1Ref.current) routeLine1Ref.current.setStyle({ opacity: 0.9, color: '#dc3545' });
      if (routeLine2Ref.current) routeLine2Ref.current.setStyle({ opacity: 0.5, color: '#0d6efd' });
    } else if (progress < 65) {
      currentPos = [...patientPos];
      angle = 0;

      if (routeLine1Ref.current) routeLine1Ref.current.setStyle({ opacity: 0.6, color: '#dc3545' });
      if (routeLine2Ref.current) routeLine2Ref.current.setStyle({ opacity: 0.6, color: '#0d6efd' });
    } else {
      const t = Math.min(1, (progress - 65) / 35);
      const interp = interpolatePath(route2Coords, t, patientPos, hospitalPos);
      currentPos = interp.pos;
      angle = interp.angle;

      // Make leg 1 dim and leg 2 bright
      if (routeLine1Ref.current) routeLine1Ref.current.setStyle({ opacity: 0.4, color: '#dc3545' });
      if (routeLine2Ref.current) routeLine2Ref.current.setStyle({ opacity: 0.9, color: '#0d6efd' });
    }

    // Move ambulance marker
    markerAmbulanceRef.current.setLatLng(currentPos);

    // Apply rotation inside Leaflet Custom Marker Div
    const ambElement = document.getElementById('leaflet-ambulance');
    if (ambElement) {
      // Emojis face left by default. So flip it horizontally to face right (scaleX(-1))
      // Then rotate. Since north is positive, adjust angle rotation.
      ambElement.style.transform = `scaleX(-1) rotate(${-angle}deg)`;
    }

    // Pan map to keep ambulance in view if user zooms in
    if (mapInstanceRef.current && progress % 5 === 0) {
      const bounds = mapInstanceRef.current.getBounds();
      if (!bounds.contains(currentPos)) {
        mapInstanceRef.current.panTo(currentPos);
      }
    }
  }, [progress, leafletLoaded, gpsCoordinates, gpsStatus, route1Coords, route2Coords, hubCoordinates, hospitalCoordinates]);


  // Sound generator using Web Audio API
  const startSiren = () => {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;

      const osc1 = audioCtx.createOscillator();
      const osc2 = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();

      osc1.type = 'sawtooth';
      osc2.type = 'sine';

      // Keep volume low and safe (limit to 0.15)
      gainNode.gain.setValueAtTime(isMuted ? 0 : 0.15, audioCtx.currentTime);

      osc1.connect(gainNode);
      osc2.connect(gainNode);
      gainNode.connect(audioCtx.destination);

      osc1.start();
      osc2.start();

      osc1Ref.current = osc1;
      osc2Ref.current = osc2;
      gainNodeRef.current = gainNode;

      // Siren dual-tone frequency toggler
      let toggle = false;
      sirenIntervalRef.current = setInterval(() => {
        if (!audioCtx || audioCtx.state === 'closed') return;
        const now = audioCtx.currentTime;
        if (toggle) {
          osc1.frequency.setValueAtTime(650, now);
          osc2.frequency.setValueAtTime(655, now);
        } else {
          osc1.frequency.setValueAtTime(450, now);
          osc2.frequency.setValueAtTime(455, now);
        }
        toggle = !toggle;
      }, 500); // Toggle every 500ms (Hi-Lo siren)

    } catch (err) {
      console.warn("AudioContext standard warning:", err);
    }
  };

  const stopSiren = () => {
    if (sirenIntervalRef.current) {
      clearInterval(sirenIntervalRef.current);
      sirenIntervalRef.current = null;
    }
    if (osc1Ref.current) {
      try { osc1Ref.current.stop(); } catch(e) {}
      osc1Ref.current = null;
    }
    if (osc2Ref.current) {
      try { osc2Ref.current.stop(); } catch(e) {}
      osc2Ref.current = null;
    }
    if (audioCtxRef.current) {
      if (audioCtxRef.current.state !== 'closed') {
        try {
          audioCtxRef.current.close().catch(() => {});
        } catch(e) {}
      }
      audioCtxRef.current = null;
    }
  };

  // Toggle Mute
  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (gainNodeRef.current && audioCtxRef.current) {
      gainNodeRef.current.gain.setValueAtTime(nextMuted ? 0 : 0.15, audioCtxRef.current.currentTime);
    }
  };

  // Handle Dispatch updates
  useEffect(() => {
    startSiren();

    const interval = setInterval(() => {
      setProgress(prev => {
        const nextProgress = prev + 1;
        
        // Update ETA and Status Text based on timeline progress (0 to 100)
        if (nextProgress < 20) {
          setStatusText('🚨 Dispatching ambulance from emergency hub...');
          setEta(15);
        } else if (nextProgress < 45) {
          setStatusText('🛣️ Ambulance is en route to patient location...');
          setEta(Math.max(10, 15 - Math.round(nextProgress/4)));
        } else if (nextProgress < 65) {
          setStatusText('🚑 Arrived at patient! Loading vitals & stabilizing...');
          setEta(6);
        } else if (nextProgress < 90) {
          setStatusText(`🏥 Heading to ${hospitalName} Emergency Room...`);
          setEta(Math.max(2, 6 - Math.round((nextProgress-60)/8)));
        } else if (nextProgress >= 100) {
          setStatusText(`✅ Patient arrived at ${hospitalName} ER! Admitting patient.`);
          setEta(0);
          stopSiren();
          clearInterval(interval);
          return 100;
        }

        return nextProgress;
      });
    }, 200); // Speed up transition for presentation

    return () => {
      clearInterval(interval);
      stopSiren();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hospitalName]);

  const overlayStyle = {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2000,
    backdropFilter: 'blur(4px)',
    fontFamily: '"Segoe UI", Roboto, sans-serif'
  };

  const modalStyle = {
    backgroundColor: 'var(--bg-card)',
    borderRadius: '16px',
    padding: '30px',
    width: '100%',
    maxWidth: '520px',
    boxShadow: 'var(--card-shadow)',
    border: '2px solid #dc3545',
    textAlign: 'center',
    position: 'relative',
    color: 'var(--text-primary)'
  };

  const mapStyle = {
    height: leafletLoaded && gpsStatus !== 'requesting' ? '240px' : '180px',
    backgroundImage: leafletLoaded && gpsStatus !== 'requesting' ? 'none' : 'url("/ambulance_tracking.png")',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    borderRadius: '12px',
    margin: '20px 0',
    position: 'relative',
    overflow: 'hidden',
    border: '1px solid var(--border-color)',
    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
    transition: 'all 0.3s ease'
  };


  const closeBtnStyle = {
    position: 'absolute',
    top: '15px',
    right: '15px',
    background: 'none',
    border: 'none',
    fontSize: '20px',
    cursor: 'pointer',
    color: 'var(--text-secondary)'
  };

  const statusBadgeStyle = {
    backgroundColor: '#ffebee',
    color: '#dc3545',
    padding: '8px 16px',
    borderRadius: '20px',
    fontSize: '14px',
    fontWeight: 'bold',
    display: 'inline-block',
    marginBottom: '15px'
  };

  // Calculate coordinates for moving GPS tracker dot along the 2-leg route:
  // Leg 1: Rescue 1122 Hub (10%, 60%) to Patient GPS/User Location (50%, 30%)
  // Leg 2: Patient Location (50%, 30%) to Selected Hospital (90%, 50%)
  const getAmbulanceState = () => {
    if (progress < 50) {
      // Leg 1: Hub -> Patient (progress 0 to 50)
      const t = progress / 50;
      const x = 10 + t * 40; // 10% to 50%
      const y = 60 - t * 30; // 60% to 30%
      return { x, y, angle: -36.87 }; // Tilts upwards to the right
    } else if (progress < 65) {
      // Stationary at Patient Location (progress 50 to 65)
      return { x: 50, y: 30, angle: 0 };
    } else {
      // Leg 2: Patient -> Hospital (progress 65 to 100)
      const t = Math.min(1, (progress - 65) / 35);
      const x = 50 + t * 40; // 50% to 90%
      const y = 30 + t * 20; // 30% to 50%
      return { x, y, angle: 26.57 }; // Tilts downwards to the right
    }
  };

  const { x: ambX, y: ambY, angle: ambAngle } = getAmbulanceState();

  return (
    <div style={overlayStyle}>
      <div style={modalStyle}>
        <button style={closeBtnStyle} onClick={onClose}>✕</button>

        <div style={statusBadgeStyle}>🚨 EMERGENCY ACTIVE</div>
        
        <h3 style={{ margin: '0 0 10px 0', fontSize: '22px' }}>Ambulance Dispatch Tracker</h3>
        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '14px' }}>
          Destination: <strong>{hospitalName}</strong>
        </p>

        {/* GPS Coordinates Display */}
        <div style={{
          marginTop: '10px',
          padding: '8px 12px',
          borderRadius: '8px',
          backgroundColor: 'var(--bg-primary)',
          fontSize: '13px',
          fontWeight: 'bold',
          color: gpsStatus === 'acquired' ? 'var(--primary-green)' : 'var(--text-secondary)',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          border: '1px solid var(--border-color)',
          transition: 'all 0.3s ease'
        }}>
          {gpsStatus === 'requesting' && (
            <>🛰️ Requesting patient GPS location...</>
          )}
          {gpsStatus === 'acquired' && gpsCoordinates && (
            <>🛰️ Dispatching to GPS: {gpsCoordinates.lat}° N, {gpsCoordinates.lng}° E</>
          )}
          {(gpsStatus === 'denied' || gpsStatus === 'unsupported') && (
            <>🛰️ Dispatching to User Location (Fallback Mode)</>
          )}
        </div>

        {/* The Visual Grid Map */}
        <div style={mapStyle}>
          <div 
            ref={mapContainerRef} 
            style={{ 
              width: '100%', 
              height: '100%', 
              position: 'absolute', 
              top: 0, 
              left: 0,
              zIndex: 1,
              opacity: leafletLoaded && gpsStatus !== 'requesting' ? 1 : 0,
              pointerEvents: leafletLoaded && gpsStatus !== 'requesting' ? 'auto' : 'none'
            }} 
          />

          {/* If Leaflet is not loaded, or GPS is still requesting, show static fallback */}
          {(!leafletLoaded || gpsStatus === 'requesting') ? (
            <>
              {/* Subtle grid lines overlay */}
              <div style={{ position: 'absolute', width: '100%', height: '100%', opacity: 0.05, backgroundImage: 'linear-gradient(rgba(0,86,179,0.3) 1px, transparent 1px), linear-gradient(90deg, rgba(0,86,179,0.3) 1px, transparent 1px)', backgroundSize: '20px 20px', zIndex: 1 }}></div>
              
              {/* SVG Animated Route Lines */}
              <svg style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 2 }}>
                {/* Route 1: Hub to Patient */}
                <line 
                  x1="10%" y1="60%" x2="50%" y2="30%" 
                  stroke="rgba(220, 53, 69, 0.4)" 
                  strokeWidth="4" 
                  strokeLinecap="round"
                />
                <line 
                  x1="10%" y1="60%" x2="50%" y2="30%" 
                  stroke="#dc3545" 
                  strokeWidth="4" 
                  strokeLinecap="round"
                  strokeDasharray="8,6" 
                  style={{
                    animation: 'routeFlow 1s linear infinite',
                    opacity: progress < 50 ? 1 : 0.4
                  }}
                />

                {/* Route 2: Patient to Hospital */}
                <line 
                  x1="50%" y1="30%" x2="90%" y2="50%" 
                  stroke="rgba(13, 110, 253, 0.4)" 
                  strokeWidth="4" 
                  strokeLinecap="round"
                />
                <line 
                  x1="50%" y1="30%" x2="90%" y2="50%" 
                  stroke="#0d6efd" 
                  strokeWidth="4" 
                  strokeLinecap="round"
                  strokeDasharray="8,6" 
                  style={{
                    animation: 'routeFlow 1s linear infinite',
                    opacity: progress >= 65 ? 1 : 0.4
                  }}
                />
              </svg>

              {/* Marker 1: Rescue 1122 Hub */}
              <div style={{
                position: 'absolute',
                left: '10%',
                top: '60%',
                transform: 'translate(-50%, -50%)',
                zIndex: 4,
                textAlign: 'center'
              }}>
                <div style={{
                  width: '26px',
                  height: '26px',
                  backgroundColor: '#dc3545',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '12px',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.4)',
                  border: '2px solid white'
                }}>
                  🏢
                </div>
                <div style={{
                  position: 'absolute',
                  top: '28px',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  backgroundColor: 'rgba(0,0,0,0.8)',
                  color: 'white',
                  fontSize: '9px',
                  padding: '2px 6px',
                  borderRadius: '4px',
                  whiteSpace: 'nowrap',
                  fontWeight: 'bold',
                  boxShadow: '0 2px 4px rgba(0,0,0,0.3)'
                }}>
                  Rescue 1122 Hub
                </div>
              </div>

              {/* Marker 2: Patient GPS Location */}
              <div style={{
                position: 'absolute',
                left: '50%',
                top: '30%',
                transform: 'translate(-50%, -50%)',
                zIndex: 5,
                textAlign: 'center'
              }}>
                <div 
                  style={{
                    position: 'absolute',
                    left: '50%',
                    top: '50%',
                    width: '36px',
                    height: '36px',
                    backgroundColor: 'rgba(59, 130, 246, 0.3)',
                    borderRadius: '50%',
                    animation: 'patientPulse 1.5s infinite',
                    transform: 'translate(-50%, -50%)',
                    zIndex: -1
                  }}
                />
                <div style={{
                  width: '26px',
                  height: '26px',
                  backgroundColor: '#3b82f6',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '12px',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.4)',
                  border: '2px solid white'
                }}>
                  📍
                </div>
                <div style={{
                  position: 'absolute',
                  bottom: '28px',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  backgroundColor: '#3b82f6',
                  color: 'white',
                  fontSize: '9px',
                  padding: '2px 6px',
                  borderRadius: '4px',
                  whiteSpace: 'nowrap',
                  fontWeight: 'bold',
                  boxShadow: '0 2px 4px rgba(0,0,0,0.3)'
                }}>
                  {gpsStatus === 'acquired' ? 'You (GPS)' : 'Patient'}
                </div>
              </div>

              {/* Marker 3: Target Hospital */}
              <div style={{
                position: 'absolute',
                left: '90%',
                top: '50%',
                transform: 'translate(-50%, -50%)',
                zIndex: 4,
                textAlign: 'center'
              }}>
                <div 
                  style={{
                    position: 'absolute',
                    left: '50%',
                    top: '50%',
                    width: '36px',
                    height: '36px',
                    backgroundColor: 'rgba(25, 135, 84, 0.3)',
                    borderRadius: '50%',
                    animation: 'hospitalPulse 1.5s infinite',
                    transform: 'translate(-50%, -50%)',
                    zIndex: -1
                  }}
                />
                <div style={{
                  width: '26px',
                  height: '26px',
                  backgroundColor: '#198754',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '12px',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.4)',
                  border: '2px solid white'
                }}>
                  🏥
                </div>
                <div style={{
                  position: 'absolute',
                  top: '28px',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  backgroundColor: 'rgba(0,0,0,0.8)',
                  color: 'white',
                  fontSize: '9px',
                  padding: '2px 6px',
                  borderRadius: '4px',
                  whiteSpace: 'nowrap',
                  fontWeight: 'bold',
                  boxShadow: '0 2px 4px rgba(0,0,0,0.3)'
                }}>
                  {hospitalName}
                </div>
              </div>

              {/* Active Pulsing Ambulance Tracker */}
              <div 
                style={{ 
                  position: 'absolute', 
                  left: `${ambX}%`, 
                  top: `${ambY}%`, 
                  transform: 'translate(-50%, -50%)', 
                  zIndex: 10,
                  transition: 'left 0.2s linear, top 0.2s linear, transform 0.2s linear',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  filter: 'drop-shadow(0 4px 6px rgba(0,0,0,0.3))'
                }}
              >
                {/* Red pulsing glow when ambulance is active and moving */}
                {progress < 100 && (
                  <div 
                    style={{
                      position: 'absolute',
                      width: '38px',
                      height: '38px',
                      backgroundColor: 'rgba(220, 53, 69, 0.25)',
                      borderRadius: '50%',
                      border: '2px dashed #dc3545',
                      animation: 'pulseGlow 1.2s infinite',
                      zIndex: -1
                    }}
                  />
                )}
                {/* The Ambulance emoji, flipped to face right and tilted to follow direction of travel */}
                <div 
                  style={{ 
                    transform: `scaleX(-1) rotate(${ambAngle}deg)`, 
                    fontSize: '28px',
                    transition: 'transform 0.3s ease',
                    display: 'inline-block'
                  }}
                >
                  🚑
                </div>
              </div>
            </>
          ) : null}

          {/* Pulse glow animation keyframes */}
          <style>{`
            @keyframes routeFlow {
              to {
                stroke-dashoffset: -20;
              }
            }
            @keyframes pulseGlow {
              0% {
                transform: scale(0.9);
                box-shadow: 0 0 0 0 rgba(220, 53, 69, 0.7);
              }
              70% {
                transform: scale(1.15);
                box-shadow: 0 0 0 12px rgba(220, 53, 69, 0);
              }
              100% {
                transform: scale(0.9);
                box-shadow: 0 0 0 0 rgba(220, 53, 69, 0);
              }
            }
            @keyframes patientPulse {
              0% {
                transform: scale(0.6);
                opacity: 1;
              }
              100% {
                transform: scale(2.2);
                opacity: 0;
              }
            }
            @keyframes hospitalPulse {
              0% {
                transform: scale(0.6);
                opacity: 1;
              }
              100% {
                transform: scale(2.2);
                opacity: 0;
              }
            }
            .leaflet-custom-marker {
              background: none !important;
              border: none !important;
              box-shadow: none !important;
            }
          `}</style>
        </div>


        <div style={{ margin: '15px 0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', fontSize: '15px', marginBottom: '8px' }}>
            <span>Status:</span>
            <span style={{ color: '#dc3545' }}>{statusText}</span>
          </div>
          
          {/* Progress Bar */}
          <div style={{ width: '100%', height: '8px', backgroundColor: 'var(--bg-primary)', borderRadius: '4px', overflow: 'hidden' }}>
            <div style={{ width: `${progress}%`, height: '100%', backgroundColor: '#dc3545', transition: 'width 0.2s ease' }}></div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-around', margin: '20px 0 10px 0', borderTop: '1px solid var(--border-color)', paddingTop: '15px' }}>
          <div>
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>ESTIMATED ARRIVAL</span>
            <h3 style={{ margin: '5px 0 0 0', fontSize: '24px', color: '#dc3545' }}>{eta} min</h3>
          </div>
          <div>
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>SIREN CONTROL</span>
            <div>
              <button 
                onClick={handleToggleMute}
                style={{ 
                  marginTop: '5px', 
                  padding: '6px 12px', 
                  borderRadius: '15px', 
                  border: 'none', 
                  backgroundColor: isMuted ? 'var(--badge-bg)' : '#dc3545',
                  color: isMuted ? 'var(--text-primary)' : 'white',
                  cursor: 'pointer',
                  fontWeight: 'bold',
                  fontSize: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                {isMuted ? '🔊 Unmute Siren' : '🔇 Mute Siren'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AmbulanceSimulator;
