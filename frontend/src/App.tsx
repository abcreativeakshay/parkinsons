import { useState, useRef, useEffect } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { 
  UploadCloud, Activity, Undo2, RotateCcw, 
  FileImage, Info, BarChart3, ShieldAlert, Menu, 
  FileText, Sliders, AlertTriangle, Printer
} from 'lucide-react';
import './index.css';

interface PredictionResult {
  prediction: string;
  confidence: number;
  raw_scores: number[];
}

type NavType = 'console' | 'analytics' | 'report' | 'calibration' | 'disclaimer' | 'terms';
type TabType = 'draw' | 'upload';
type GuideType = 'none' | 'spiral' | 'wave';

function App() {
  // Navigation sidebar & loading state
  const [loadingScreen, setLoadingScreen] = useState<boolean>(true);
  const [loadingScreenFade, setLoadingScreenFade] = useState<boolean>(false);
  const [activeNav, setActiveNav] = useState<NavType>('console');
  
  // Console tabs (Draw vs Upload)
  const [activeTab, setActiveTab] = useState<TabType>('draw');
  
  // File Upload State
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  
  // Drawing Canvas State
  const [paths, setPaths] = useState<Array<Array<{ x: number; y: number }>>>([]);
  const [currentPath, setCurrentPath] = useState<Array<{ x: number; y: number }>>([]);
  const [guide, setGuide] = useState<GuideType>('spiral');
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  
  // Loading & Results
  const [loading, setLoading] = useState<boolean>(false);
  const [result, setResult] = useState<PredictionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState<boolean>(false);
  
  // Calibration Setting (Decision Boundary)
  const [decisionBoundary, setDecisionBoundary] = useState<number>(0.50);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Pointing to the deployed Hugging Face Space
  const API_URL = "https://abcreativeakshay-parkinson.hf.space/predict";

  // --- INITIAL LOADING OVERLAY ---
  useEffect(() => {
    const timer = setTimeout(() => {
      setLoadingScreenFade(true);
      const removeTimer = setTimeout(() => {
        setLoadingScreen(false);
      }, 600);
      return () => clearTimeout(removeTimer);
    }, 1800);
    return () => clearTimeout(timer);
  }, []);

  // --- DRAWING CANVAS LOGIC ---
  
  const drawSpiralGuide = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    ctx.save();
    ctx.strokeStyle = '#d1d5db';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    const centerX = width / 2;
    const centerY = height / 2;
    const a = 0;
    const b = 2.8; 
    for (let theta = 0; theta < 45; theta += 0.15) {
      const r = a + b * theta;
      const x = centerX + r * Math.cos(theta);
      const y = centerY + r * Math.sin(theta);
      if (theta === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  };

  const drawWaveGuide = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    ctx.save();
    ctx.strokeStyle = '#d1d5db';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    const centerY = height / 2;
    for (let x = 15; x < width - 15; x++) {
      const y = centerY + 50 * Math.sin((x / width) * Math.PI * 4);
      if (x === 15) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  };

  const renderCanvas = (includeGuide: boolean = true) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear and fill white background
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw guidelines if needed
    if (includeGuide && guide !== 'none') {
      if (guide === 'spiral') {
        drawSpiralGuide(ctx, canvas.width, canvas.height);
      } else if (guide === 'wave') {
        drawWaveGuide(ctx, canvas.width, canvas.height);
      }
    }

    // Draw user strokes
    ctx.strokeStyle = '#202124'; // Google dark charcoal
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Completed lines
    paths.forEach(path => {
      if (path.length < 1) return;
      ctx.beginPath();
      ctx.moveTo(path[0].x, path[0].y);
      for (let i = 1; i < path.length; i++) {
        ctx.lineTo(path[i].x, path[i].y);
      }
      ctx.stroke();
    });

    // Active line in progress
    if (currentPath.length > 0) {
      ctx.beginPath();
      ctx.moveTo(currentPath[0].x, currentPath[0].y);
      for (let i = 1; i < currentPath.length; i++) {
        ctx.lineTo(currentPath[i].x, currentPath[i].y);
      }
      ctx.stroke();
    }
  };

  // Redraw canvas whenever paths, guidelines, activeTab, or drawing state changes
  useEffect(() => {
    if (activeTab === 'draw' && activeNav === 'console') {
      renderCanvas(true);
    }
  }, [paths, currentPath, guide, activeTab, activeNav]);

  const getCoordinates = (e: any) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    
    const rect = canvas.getBoundingClientRect();
    
    let clientX = 0;
    let clientY = 0;
    
    if (e.touches && e.touches.length > 0) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else if (e.changedTouches && e.changedTouches.length > 0) {
      clientX = e.changedTouches[0].clientX;
      clientY = e.changedTouches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }
    
    // Scale client coords to match canvas coordinate system exactly
    return {
      x: (clientX - rect.left) * (canvas.width / rect.width),
      y: (clientY - rect.top) * (canvas.height / rect.height)
    };
  };

  const startDrawing = (e: any) => {
    e.preventDefault();
    const coords = getCoordinates(e);
    setIsDrawing(true);
    setCurrentPath([coords]);
  };

  const drawStroke = (e: any) => {
    if (!isDrawing) return;
    e.preventDefault();
    const coords = getCoordinates(e);
    setCurrentPath(prev => [...prev, coords]);
  };

  const stopDrawing = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    
    if (currentPath.length > 0) {
      setPaths(prev => [...prev, currentPath]);
    }
    setCurrentPath([]);
  };

  const handleUndo = () => {
    setPaths(prev => prev.slice(0, -1));
    setResult(null);
    setError(null);
  };

  const handleClearCanvas = () => {
    setPaths([]);
    setCurrentPath([]);
    setResult(null);
    setError(null);
  };

  // --- FILE UPLOAD LOGIC ---

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  const processFile = (selectedFile: File) => {
    if (!selectedFile.type.startsWith('image/')) {
      setError("Please select a valid image file.");
      return;
    }
    
    setFile(selectedFile);
    setError(null);
    setResult(null);
    
    const reader = new FileReader();
    reader.onload = (e) => setPreview(e.target?.result as string);
    reader.readAsDataURL(selectedFile);
  };

  const handleDrag = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const clearFile = () => {
    setFile(null);
    setPreview(null);
    setResult(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // --- API PREDICTION LOGIC ---

  const submitDrawing = () => {
    if (paths.length === 0) {
      setError("Please draw a spiral or wave pattern first.");
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);

    const canvas = canvasRef.current;
    if (!canvas) return;

    // Redraw without guide lines for accurate classification
    renderCanvas(false);

    canvas.toBlob((blob) => {
      // Re-enable guides on the UI canvas
      renderCanvas(true);

      if (!blob) {
        setError("Failed to process drawn image.");
        setLoading(false);
        return;
      }

      const drawingFile = new File([blob], "drawing.png", { type: "image/png" });
      sendPredictionRequest(drawingFile);
    }, 'image/png');
  };

  const submitUploadedFile = () => {
    if (!file) return;
    setLoading(true);
    setError(null);
    setResult(null);
    sendPredictionRequest(file);
  };

  const sendPredictionRequest = async (imageFile: File) => {
    const formData = new FormData();
    formData.append("file", imageFile);

    try {
      const response = await fetch(API_URL, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        let errorMessage = `Server error (${response.status})`;
        try {
          const errorData = await response.json();
          if (errorData && errorData.detail) {
            errorMessage = typeof errorData.detail === 'string' 
              ? errorData.detail 
              : JSON.stringify(errorData.detail);
          }
        } catch {
          try {
            const errorText = await response.text();
            if (errorText) {
              errorMessage = errorText;
            }
          } catch {}
        }
        throw new Error(errorMessage);
      }

      const data = await response.json();
      setResult(data);
    } catch (err: any) {
      console.error(err);
      if (err.message && err.message.includes("Failed to fetch")) {
        setError("Failed to connect to backend. Please check if your FastAPI Hugging Face Space is active.");
      } else {
        setError(err.message || "An unexpected error occurred while communicating with the server.");
      }
    } finally {
      setLoading(false);
    }
  };

  // --- CALIBRATION INTERPOLATION ---
  // If we have raw scores, we evaluate the diagnosis based on the user's decision boundary:
  // raw_scores[0] = Healthy, raw_scores[1] = Parkinson's
  const getCalibratedPrediction = () => {
    if (!result || !result.raw_scores) return null;
    
    const parkinsonProb = result.raw_scores[1];
    const isParkinson = parkinsonProb >= decisionBoundary;
    
    return {
      prediction: isParkinson ? "Parkinson" : "Healthy",
      confidence: isParkinson ? parkinsonProb : result.raw_scores[0]
    };
  };

  const calibrated = getCalibratedPrediction();

  return (
    <>
      {/* 1. fullscreen Loading Screen Overlay */}
      {loadingScreen && (
        <div className={`loading-screen ${loadingScreenFade ? 'fade-out' : ''}`}>
          <div className="loading-brain">🧠</div>
          <h2 className="loading-title">Neuro<span>SSL</span></h2>
          <p className="loading-status">Connecting to Edge Diagnostics...</p>
          <div className="loading-bar-container">
            <div className="loading-bar"></div>
          </div>
        </div>
      )}

      {/* 2. Main Workstation Application Container */}
      <div className="app-layout">
        {/* SIDEBAR */}
        <aside className="sidebar">
          <div>
            <div className="sidebar-header">
              <div className="sidebar-brain-box">🧠</div>
              <div>
                <h1 className="sidebar-title">NeuroSSL</h1>
                <div className="sidebar-subtitle">CLINICAL WORKSTATION V1.0 🏥</div>
              </div>
            </div>

            <div className="sidebar-section-title">Medical Suite 🩺</div>
            <nav className="nav-list">
              <button 
                className={`nav-item ${activeNav === 'console' ? 'active' : ''}`}
                onClick={() => setActiveNav('console')}
              >
                <Activity className="nav-icon" /> Diagnostic Console
              </button>
              <button 
                className={`nav-item ${activeNav === 'analytics' ? 'active' : ''}`}
                onClick={() => setActiveNav('analytics')}
              >
                <BarChart3 className="nav-icon" /> Quantitative Analytics
              </button>
              <button 
                className={`nav-item ${activeNav === 'report' ? 'active' : ''}`}
                onClick={() => setActiveNav('report')}
              >
                <FileText className="nav-icon" /> Diagnostic Report
              </button>
              <button 
                className={`nav-item ${activeNav === 'calibration' ? 'active' : ''}`}
                onClick={() => setActiveNav('calibration')}
              >
                <Sliders className="nav-icon" /> Calibration Settings ⚙️
              </button>
            </nav>

            <div className="sidebar-section-title">Legal & Info ℹ️</div>
            <nav className="nav-list">
              <button 
                className={`nav-item ${activeNav === 'disclaimer' ? 'active' : ''}`}
                onClick={() => setActiveNav('disclaimer')}
              >
                <AlertTriangle className="nav-icon" /> Disclaimer
              </button>
              <button 
                className={`nav-item ${activeNav === 'terms' ? 'active' : ''}`}
                onClick={() => setActiveNav('terms')}
              >
                <ShieldAlert className="nav-icon" /> Terms of Service
              </button>
            </nav>
          </div>

          <div className="sidebar-footer">
            <div className="matrix-card">
              <div className="matrix-title">Calibration Matrix</div>
              <div className="matrix-row">
                <span className="matrix-label">Decision Boundary:</span>
                <span className="matrix-value">t = {decisionBoundary.toFixed(2)}</span>
              </div>
              <div className="matrix-row">
                <span className="matrix-label">Scaling Temp:</span>
                <span className="matrix-value">T = 1.6995</span>
              </div>
              <div className="matrix-row">
                <span className="matrix-label">Uncertainty Samples:</span>
                <span className="matrix-value">N = 10 runs</span>
              </div>
            </div>

            <div className="sidebar-sys-info">
              <span>
                <span style={{ color: 'var(--text-muted)' }}>Neural Encoder:</span>
                <span>MobileNetV2</span>
              </span>
              <span>
                <span style={{ color: 'var(--text-muted)' }}>Co-variance:</span>
                <span>Second Order</span>
              </span>
              <span>
                <span style={{ color: 'var(--text-muted)' }}>Acceleration:</span>
                <span style={{ color: '#10b981', fontWeight: 'bold' }}>Edge Engine</span>
              </span>
            </div>
          </div>
        </aside>

        {/* MAIN PANEL */}
        <main className="main-panel">
          {/* TOP HEADER */}
          <header className="top-header">
            <div className="top-header-left">
              <button className="menu-toggle" aria-label="Toggle menu">
                <Menu size={24} />
              </button>
              <div className="header-title-group">
                <h2>🧠 Clinical Diagnostics Sandbox</h2>
                <p>Upload spiral drawings or test demo cohorts using Platt calibrated networks</p>
              </div>
            </div>
            <div>
              <div className="inference-badge">
                <span className="inference-dot"></span> Inference Engine Ready
              </div>
            </div>
          </header>

          {/* VIEWPORT PANEL CONTAINER */}
          <div className="viewport-container">
            {/* Nav Tab 1: DIAGNOSTIC CONSOLE */}
            {activeNav === 'console' && (
              <div className="workspace-grid">
                
                {/* Column 1: Patient input settings */}
                <section className="workspace-col" aria-label="Patient Scan Input">
                  <div className="col-header">1. 🩺 Patient Scan Input</div>
                  <div className="col-body">
                    {/* Console switcher (draw on screen vs upload file) */}
                    <div className="workspace-tabs">
                      <button 
                        className={`workspace-tab-btn ${activeTab === 'draw' ? 'active' : ''}`}
                        onClick={() => { setActiveTab('draw'); setError(null); }}
                      >
                        Draw on Screen
                      </button>
                      <button 
                        className={`workspace-tab-btn ${activeTab === 'upload' ? 'active' : ''}`}
                        onClick={() => { setActiveTab('upload'); setError(null); }}
                      >
                        Browse Files
                      </button>
                    </div>

                    {activeTab === 'draw' ? (
                      <div className="guide-selector-group">
                        <label htmlFor="pattern-select">Pattern Guide Template</label>
                        <select 
                          id="pattern-select"
                          value={guide} 
                          onChange={(e) => setGuide(e.target.value as GuideType)}
                          className="guide-select-box"
                        >
                          <option value="none">No Guide (Free Draw)</option>
                          <option value="spiral">Archimedean Spiral</option>
                          <option value="wave">Sinusoidal Wave</option>
                        </select>
                      </div>
                    ) : (
                      <div 
                        className={`mini-upload-area ${dragActive ? 'drag-active' : ''}`}
                        onDragEnter={handleDrag}
                        onDragLeave={handleDrag}
                        onDragOver={handleDrag}
                        onDrop={handleDrop}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <input
                          ref={fileInputRef}
                          type="file"
                          style={{ display: 'none' }}
                          accept="image/*"
                          onChange={handleFileChange}
                        />
                        <UploadCloud className="mini-upload-icon" />
                        <div className="mini-upload-text">
                          {file ? file.name : "Drag & drop slice or Click"}
                        </div>
                      </div>
                    )}

                    <div style={{ marginTop: '1.5rem' }}>
                      <button 
                        className="btn-workstation" 
                        disabled={loading || (activeTab === 'draw' ? paths.length === 0 : !file)}
                        onClick={activeTab === 'draw' ? submitDrawing : submitUploadedFile}
                      >
                        {loading ? (
                          <><span className="loader"></span> Running Diagnostics...</>
                        ) : (
                          "Run Diagnostics"
                        )}
                      </button>

                      {(activeTab === 'upload' && preview) && (
                        <button className="btn-workstation-secondary" onClick={clearFile}>
                          Clear Input
                        </button>
                      )}
                    </div>

                    <div className="help-tips">
                      <h4>Sandbox Instructions</h4>
                      <p style={{ marginTop: '0.25rem', lineHeight: '1.3' }}>
                        {activeTab === 'draw' 
                          ? "Select a template guide, draw carefully inside the coordinate area in Column 2, and execute diagnostics." 
                          : "Upload a high contrast PNG/JPG drawing slice of a spiral or wave, then click Run Diagnostics."}
                      </p>
                    </div>
                  </div>
                </section>

                {/* Column 2: Interactive attention mapping / Drawing board */}
                <section className="workspace-col" aria-label="Neural Attention Mapping">
                  <div className="col-header">2. 🧠 Neural Attention Mapping</div>
                  <div className="col-body canvas-col-body">
                    {/* Dark Toolbar */}
                    <div className="canvas-toolbar">
                      <div className="canvas-toolbar-title">
                        {activeTab === 'draw' ? "Interactive Canvas: t.draw" : "Drawing Slice Preview"}
                      </div>
                      {activeTab === 'draw' && (
                        <div className="canvas-toolbar-btns">
                          <button 
                            className="canvas-toolbar-btn" 
                            onClick={handleUndo} 
                            disabled={paths.length === 0 || loading}
                          >
                            <Undo2 size={12} style={{ display: 'inline', marginRight: '2px' }} /> Undo
                          </button>
                          <button 
                            className="canvas-toolbar-btn" 
                            onClick={handleClearCanvas} 
                            disabled={paths.length === 0 || loading}
                          >
                            <RotateCcw size={12} style={{ display: 'inline', marginRight: '2px' }} /> Reset
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Dark Canvas Center */}
                    <div className="canvas-col-container">
                      {activeTab === 'draw' ? (
                        <div className="canvas-col-wrapper">
                          <canvas
                            ref={canvasRef}
                            width={350}
                            height={350}
                            className="canvas-col-element"
                            onMouseDown={startDrawing}
                            onMouseMove={drawStroke}
                            onMouseUp={stopDrawing}
                            onMouseLeave={stopDrawing}
                            onTouchStart={startDrawing}
                            onTouchMove={drawStroke}
                            onTouchEnd={stopDrawing}
                          />
                        </div>
                      ) : (
                        <div className="dark-canvas-preview-container">
                          {preview ? (
                            <img src={preview} alt="Input Slice" className="dark-canvas-preview-img" />
                          ) : (
                            <div style={{ color: '#9ca3af', textAlign: 'center' }}>
                              <FileImage size={48} strokeWidth={1} style={{ marginBottom: '0.75rem' }} />
                              <p style={{ fontSize: '0.85rem' }}>Upload patient drawing scan to begin diagnostics</p>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="canvas-tip">
                        💡 Tip: Use stylus or trackpad for precise motor trace mapping
                      </div>
                    </div>
                  </div>
                </section>

                {/* Column 3: Diagnostic Assessment */}
                <section className="workspace-col" aria-label="Diagnostic Assessment">
                  <div className="col-header">3. 📋 Diagnostic Assessment</div>
                  <div className="col-body">
                    {/* Display prediction result if exists */}
                    {calibrated ? (
                      <div>
                        <div className={`assessment-header ${calibrated.prediction.toLowerCase()}`}>
                          <span>Result: {calibrated.prediction}</span>
                          <span>{(calibrated.confidence * 100).toFixed(1)}%</span>
                        </div>

                        <div className="confidence-bar-bg">
                          <div 
                            className="confidence-bar-fill" 
                            style={{ 
                              width: `${calibrated.confidence * 100}%`,
                              backgroundColor: calibrated.prediction === 'Healthy' ? 'var(--secondary)' : 'var(--danger)'
                            }}
                          ></div>
                        </div>

                        <div className="diag-summary-card">
                          <h4>Classification Details</h4>
                          <p>
                            {calibrated.prediction === 'Parkinson' 
                              ? "The convolutional network has flagged substantial tremor tremors/frequency markers in the drawing, correlating to a Parkinsonian signature." 
                              : "The motor lines display normal control trajectory. No Parkinsonian tremor markers were identified above the calibration boundary."}
                          </p>
                        </div>

                        <div className="diag-summary-card" style={{ marginTop: '0.75rem' }}>
                          <h4>Calibration Info</h4>
                          <p>
                            Current Decision Boundary: <strong>t = {decisionBoundary.toFixed(2)}</strong>. You can fine-tune this in the Calibration Settings sidebar tab.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="diagnostic-assessment-placeholder">
                        <Activity className="assessment-icon" />
                        <p style={{ fontSize: '0.85rem' }}>Awaiting scan upload and neural diagnostics execution...</p>
                      </div>
                    )}

                    {error && (
                      <div className="error-message" style={{ fontSize: '0.8rem', marginTop: 'auto' }}>
                        <Info size={16} style={{ flexShrink: 0 }} />
                        <div><strong>Execution Error:</strong> {error}</div>
                      </div>
                    )}
                  </div>
                </section>

              </div>
            )}

            {/* Nav Tab 2: QUANTITATIVE ANALYTICS */}
            {activeNav === 'analytics' && (
              <div className="metrics-page-card">
                <h2>📊 Quantitative Analytics</h2>
                <div className="metrics-grid">
                  <div className="metric-card">
                    <h3>Model Accuracy</h3>
                    <div className="metric-val">81.7%</div>
                  </div>
                  <div className="metric-card">
                    <h3>AUC-ROC</h3>
                    <div className="metric-val">0.88</div>
                  </div>
                  <div className="metric-card">
                    <h3>F1-Score</h3>
                    <div className="metric-val">82.5%</div>
                  </div>
                </div>

                <div className="confusion-section">
                  <h3>Model Confusion Matrix (Validation Dataset)</h3>
                  <table className="matrix-table">
                    <thead>
                      <tr>
                        <th>Actual Class</th>
                        <th>Predicted Healthy</th>
                        <th>Predicted Parkinson's</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td style={{ fontWeight: 600 }}>Healthy Control</td>
                        <td className="matrix-cell tp">23 (True Negative)</td>
                        <td className="matrix-cell fp">7 (False Positive)</td>
                      </tr>
                      <tr>
                        <td style={{ fontWeight: 600 }}>Parkinson's Patient</td>
                        <td className="matrix-cell fn">4 (False Negative)</td>
                        <td className="matrix-cell tn">26 (True Positive)</td>
                      </tr>
                    </tbody>
                  </table>

                  <div style={{ padding: '1rem', background: '#f9fafb', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '1.5rem' }}>
                    <strong>Validation Specifications:</strong>
                    <ul style={{ marginLeft: '1.25rem', marginTop: '0.5rem' }}>
                      <li><strong>Architecture:</strong> Transfer learning over MobileNetV2 pre-trained weights.</li>
                      <li><strong>Test Dataset:</strong> 60 digital drawing coordinates (30 healthy control / 30 patient class).</li>
                      <li><strong>Metric Highlights:</strong> High sensitivity (recall of 86.7%) ensuring high safety by minimizing false negatives.</li>
                    </ul>
                  </div>
                </div>
              </div>
            )}

            {/* Nav Tab 3: DIAGNOSTIC REPORT */}
            {activeNav === 'report' && (
              <div className="metrics-page-card" style={{ maxWidth: '700px' }}>
                <h2>📋 Clinical Diagnostic Report</h2>
                {calibrated ? (
                  <div id="printable-report" style={{ padding: '1rem', border: '1px solid var(--border-color)', borderRadius: '8px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid var(--primary-blue)', paddingBottom: '0.5rem', marginBottom: '1.5rem' }}>
                      <div>
                        <h3 style={{ fontSize: '1.3rem', color: 'var(--primary-blue)' }}>NEURODETECT MEDICAL DIAGNOSTICS</h3>
                        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Clinical Workstation System V1.0</p>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <p style={{ fontWeight: 'bold', fontSize: '0.85rem' }}>Report ID: ND-2026-{Math.floor(1000 + Math.random() * 9000)}</p>
                        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Date: {new Date().toLocaleDateString()}</p>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem', fontSize: '0.85rem' }}>
                      <div>
                        <strong>Subject Classification:</strong> Parkinsonian Tremor Signature
                        <br />
                        <strong>Input Mechanism:</strong> {activeTab === 'draw' ? "Digital Web Canvas Board" : "Uploaded Graphic Slice"}
                      </div>
                      <div>
                        <strong>Classifier Backbone:</strong> MobileNetV2 CNN
                        <br />
                        <strong>Decision Boundary threshold:</strong> t = {decisionBoundary.toFixed(2)}
                      </div>
                    </div>

                    <div className={`assessment-header ${calibrated.prediction.toLowerCase()}`} style={{ justifyContent: 'center', gap: '2rem' }}>
                      <span style={{ fontSize: '1.3rem' }}>Report Assessment: {calibrated.prediction.toUpperCase()}</span>
                      <span style={{ fontSize: '1.3rem' }}>{(calibrated.confidence * 100).toFixed(1)}% Confidence</span>
                    </div>

                    <div style={{ marginTop: '1.5rem', fontSize: '0.85rem' }}>
                      <strong>Assessment Findings:</strong>
                      <p style={{ marginTop: '0.5rem', color: 'var(--text-muted)', lineHeight: '1.4' }}>
                        {calibrated.prediction === 'Parkinson' 
                          ? "CRITICAL WARNING: The classifier output correlates with motor signatures found in Parkinsonian cohorts. Drawing frequency signals reveal trace tremors. Diagnostic follow-up with clinical motor exams is highly suggested."
                          : "NORMAL FINDINGS: The subject's drawing coordinates trace control templates without noticeable deviations or micro-tremor fluctuations. Findings are negative for Parkinsonian classification."}
                      </p>
                    </div>

                    <div style={{ marginTop: '3rem', borderTop: '1px solid var(--border-color)', paddingTop: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Authorized by: NeuroDetect Edge AI Engine</span>
                      <button className="btn-workstation" style={{ width: 'auto', padding: '0.5rem 1rem' }} onClick={() => window.print()}>
                        <Printer size={16} /> Print Report
                      </button>
                    </div>
                  </div>
                ) : (
                  <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                    <FileText size={48} strokeWidth={1} style={{ marginBottom: '1rem' }} />
                    <p>No diagnostics have been executed yet. Complete a console analysis to compile a patient report.</p>
                  </div>
                )}
              </div>
            )}

            {/* Nav Tab 4: CALIBRATION SETTINGS */}
            {activeNav === 'calibration' && (
              <div className="metrics-page-card" style={{ maxWidth: '600px' }}>
                <h2>⚙️ Calibration & Thresholding Settings</h2>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '1.5rem' }}>
                  Adjust the neural classifier's decision boundaries. Adjusting threshold values changes how prediction scores are classified into medical diagnosis classes.
                </p>

                <div style={{ marginBottom: '2rem', padding: '1.5rem', background: '#f8f9fa', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                  <label htmlFor="boundary-slider" style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', fontSize: '0.9rem', marginBottom: '0.5rem' }}>
                    <span>Decision Boundary Threshold (t)</span>
                    <span style={{ color: 'var(--primary-blue)', fontSize: '1.1rem' }}>t = {decisionBoundary.toFixed(2)}</span>
                  </label>
                  <input 
                    id="boundary-slider"
                    type="range" 
                    min="0.10" 
                    max="0.90" 
                    step="0.05" 
                    value={decisionBoundary} 
                    onChange={(e) => setDecisionBoundary(parseFloat(e.target.value))}
                    style={{ width: '100%', accentColor: 'var(--primary-blue)', cursor: 'pointer' }}
                  />
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                    <span>0.10 (More Sensitive / High False Positives)</span>
                    <span>0.90 (More Specific / High False Negatives)</span>
                  </div>
                </div>

                <div className="help-tips" style={{ background: '#fdf8e2', borderLeft: '4px solid #f59e0b', color: 'var(--text-main)' }}>
                  <h4>Calibration Matrix Impact</h4>
                  <p style={{ marginTop: '0.25rem', fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: '1.4' }}>
                    A lower threshold $t$ maximizes model sensitivity, ensuring most Parkinson's cases are caught, but increases false alarms. A higher threshold ensures only highly confident patterns are flagged, minimizing false alarms at the expense of missing early-stage motor tremors.
                  </p>
                </div>
              </div>
            )}

            {/* Nav Tab 5: DISCLAIMER */}
            {activeNav === 'disclaimer' && (
              <div className="terms-page-card">
                <h2>⚠️ Medical Disclaimer</h2>
                <div className="terms-alert" style={{ marginBottom: '1.5rem' }}>
                  <strong>Important Notice:</strong> NeuroDetect (NeuroSSL workstation) is an experimental diagnostic pipeline. It is not an FDA/CE cleared medical tool.
                </div>
                <div className="terms-content" style={{ maxHeight: 'none' }}>
                  <p>
                    The prediction metrics, sensitivity scores, and classification outcomes generated by this workstation are based solely on a deep convolutional network (MobileNetV2) trained on spiral and wave drawing drawings.
                  </p>
                  <p>
                    <strong>No Medical Decisions:</strong> Under no circumstances should you make adjustments to medications, treatments, or clinical diagnostic conclusions based on predictions generated by this software.
                  </p>
                  <p>
                    <strong>Clinical Verification:</strong> Patients presenting with symptoms of Parkinson's disease, including tremors, stiffness, or bradykinesia, must undergo formal neurological evaluation.
                  </p>
                </div>
              </div>
            )}

            {/* Nav Tab 6: TERMS OF SERVICE */}
            {activeNav === 'terms' && (
              <div className="terms-page-card">
                <h2>📜 Terms of Service</h2>
                <div className="terms-content" style={{ maxHeight: 'none' }}>
                  <h2>1. Acceptable Use</h2>
                  <p>
                    This workstation is provided to researchers, medical professionals, and students for evaluating the feasibility of deep-learning-based motor diagnostics. Commercial medical usage is strictly prohibited.
                  </p>

                  <h2>2. Data Policies</h2>
                  <p>
                    All drawing data, vector paths, and file uploads are processed in-memory dynamically on the cloud server. No drawing records, inputs, or diagnosis results are stored on disks or shared with third-party databases.
                  </p>

                  <h2>3. Warranties</h2>
                  <p>
                    The software is provided "as is", without warranty of any kind, express or implied, including but not limited to the warranties of merchantability, fitness for a particular purpose and noninfringement.
                  </p>
                </div>
              </div>
            )}

          </div>
        </main>
      </div>
    </>
  );
}

export default App;
