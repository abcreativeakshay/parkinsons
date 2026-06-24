import { useState, useRef, useEffect } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { UploadCloud, X, Activity, Undo2, RotateCcw, PenTool, FileImage, Info, BarChart3, ShieldAlert } from 'lucide-react';
import './index.css';

interface PredictionResult {
  prediction: string;
  confidence: number;
  raw_scores: number[];
}

type TabType = 'draw' | 'upload' | 'metrics' | 'terms';
type GuideType = 'none' | 'spiral' | 'wave';

function App() {
  // Navigation & UI tabs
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
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Pointing to the deployed Hugging Face Space
  const API_URL = "https://abcreativeakshay-parkinson.hf.space/predict";

  // --- DRAWING CANVAS LOGIC ---
  
  const drawSpiralGuide = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    ctx.save();
    ctx.strokeStyle = '#dadce0';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    const centerX = width / 2;
    const centerY = height / 2;
    const a = 0;
    const b = 2.8; // spiral spacing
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
    ctx.strokeStyle = '#dadce0';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    const centerY = height / 2;
    for (let x = 15; x < width - 15; x++) {
      const y = centerY + 50 * Math.sin((x / width) * Math.PI * 4); // sine wave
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
    if (activeTab === 'draw') {
      renderCanvas(true);
    }
  }, [paths, currentPath, guide, activeTab]);

  const getCoordinates = (e: any) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    
    const rect = canvas.getBoundingClientRect();
    
    let clientX = 0;
    let clientY = 0;
    
    // Handle touch events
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
    
    // Handle canvas element scaling via CSS (responsive scaling)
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

  return (
    <div className="app-container">
      <div className="header">
        <div className="header-logo">
          <Activity size={32} />
        </div>
        <h1>NeuroDetect</h1>
        <p>AI Parkinson's Diagnostic Tool from Drawings</p>
      </div>

      <div className="card">
        {/* Navigation Tabs */}
        <div className="tabs">
          <button 
            className={`tab-btn ${activeTab === 'draw' ? 'active' : ''}`}
            onClick={() => { setActiveTab('draw'); setError(null); setResult(null); }}
          >
            <PenTool size={16} /> Draw on Screen
          </button>
          <button 
            className={`tab-btn ${activeTab === 'upload' ? 'active' : ''}`}
            onClick={() => { setActiveTab('upload'); setError(null); setResult(null); }}
          >
            <FileImage size={16} /> Upload Drawing
          </button>
          <button 
            className={`tab-btn ${activeTab === 'metrics' ? 'active' : ''}`}
            onClick={() => { setActiveTab('metrics'); setError(null); setResult(null); }}
          >
            <BarChart3 size={16} /> Model Metrics
          </button>
          <button 
            className={`tab-btn ${activeTab === 'terms' ? 'active' : ''}`}
            onClick={() => { setActiveTab('terms'); setError(null); setResult(null); }}
          >
            <ShieldAlert size={16} /> Terms of Use
          </button>
        </div>

        {/* Tab 1: Draw Spiral/Wave */}
        {activeTab === 'draw' && (
          <div className="drawing-container">
            <div className="canvas-wrapper">
              <canvas
                ref={canvasRef}
                width={350}
                height={350}
                className="canvas-element"
                onMouseDown={startDrawing}
                onMouseMove={drawStroke}
                onMouseUp={stopDrawing}
                onMouseLeave={stopDrawing}
                onTouchStart={startDrawing}
                onTouchMove={drawStroke}
                onTouchEnd={stopDrawing}
              />
            </div>
            
            <div className="canvas-controls">
              <div className="guide-selector">
                <span>Guide template:</span>
                <select 
                  value={guide} 
                  onChange={(e) => setGuide(e.target.value as GuideType)}
                  aria-label="Select guide template"
                >
                  <option value="none">None</option>
                  <option value="spiral">Spiral Guide</option>
                  <option value="wave">Wave Guide</option>
                </select>
              </div>

              <div className="controls-group">
                <button 
                  className="btn btn-secondary btn-text" 
                  onClick={handleUndo} 
                  disabled={paths.length === 0 || loading}
                  title="Undo last stroke"
                >
                  <Undo2 size={16} /> Undo
                </button>
                <button 
                  className="btn btn-secondary btn-text" 
                  onClick={handleClearCanvas} 
                  disabled={paths.length === 0 || loading}
                  title="Clear canvas"
                >
                  <RotateCcw size={16} /> Clear
                </button>
              </div>
            </div>

            <div className="actions">
              <button 
                className="btn btn-primary" 
                onClick={submitDrawing}
                disabled={loading || paths.length === 0}
              >
                {loading ? (
                  <><span className="loader"></span> Running AI model...</>
                ) : (
                  <><Activity size={18} /> Analyze Drawing</>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Tab 2: Upload File */}
        {activeTab === 'upload' && (
          <div className="upload-container">
            {!preview ? (
              <div 
                className={`upload-area ${dragActive ? "drag-active" : ""}`}
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  className="file-input"
                  accept="image/*"
                  onChange={handleFileChange}
                  title="Upload drawing image"
                />
                <UploadCloud className="upload-icon" />
                <div className="upload-text">Drag & drop drawing here</div>
                <div className="upload-subtext">or click to browse local files</div>
                <div className="upload-subtext" style={{ marginTop: '0.75rem', fontSize: '0.8rem', opacity: 0.8 }}>
                  Supports PNG, JPG (Ideally spiral or wave drawing on white paper)
                </div>
              </div>
            ) : (
              <div className="preview-container">
                <img src={preview} alt="Drawing Preview" className="image-preview" />
                
                <div className="actions">
                  <button 
                    className="btn btn-secondary" 
                    onClick={clearFile}
                    disabled={loading}
                  >
                    <X size={18} /> Clear
                  </button>
                  <button 
                    className="btn btn-primary" 
                    onClick={submitUploadedFile}
                    disabled={loading}
                  >
                    {loading ? (
                      <><span className="loader"></span> Running AI model...</>
                    ) : (
                      <><Activity size={18} /> Analyze Image</>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Model Metrics */}
        {activeTab === 'metrics' && (
          <div className="metrics-container">
            <div className="metrics-grid">
              <div className="metric-card">
                <h3>Accuracy</h3>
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
              <h3>Confusion Matrix (Test Evaluation Set)</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '1.25rem' }}>
                Evaluated on 60 custom spiral and wave drawings (30 healthy control subjects, 30 patients diagnosed with Parkinson's disease).
              </p>
              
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

              <div style={{ padding: '1rem', background: '#f8f9fa', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '0.9rem', color: 'var(--text-muted)', marginTop: '1.5rem' }}>
                <strong>Key Details:</strong>
                <ul style={{ marginLeft: '1.25rem', marginTop: '0.5rem' }}>
                  <li><strong>Sensitivity/Recall (Parkinson's): 86.7%</strong> — The model correctly identified 26 out of 30 Parkinsonian patterns.</li>
                  <li><strong>Specificity (Healthy): 76.7%</strong> — The model correctly flagged 23 out of 30 healthy drawings.</li>
                  <li><strong>Base CNN Architecture:</strong> MobileNetV2 with Transfer Learning and Fine-Tuning.</li>
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: Terms & Conditions */}
        {activeTab === 'terms' && (
          <div className="terms-container">
            <div className="terms-alert">
              <strong>⚠️ MEDICAL DISCLAIMER:</strong> This application is an experimental machine learning project. It does not provide medical advice and is not approved as a medical device by any health authority.
            </div>

            <div className="terms-content">
              <h2>1. Scope of Use</h2>
              <p>
                NeuroDetect is provided solely for educational, scientific demonstration, and research purposes. It must not be used for diagnostic decisions, clinical guidance, or to substitute professional medical consults.
              </p>

              <h2>2. Diagnostic Disclaimer</h2>
              <p>
                Parkinson's disease diagnostics require thorough examinations by a qualified neurologist, including motor assessments (UPDRS) and medical histories. Drawing analysis is an active field of research but does not represent a standalone diagnostic indicator.
              </p>

              <h2>3. Privacy & Data Handling</h2>
              <p>
                - All drawing paths and images uploaded to this app are sent directly to a temporary cloud instance (Hugging Face Space API) to compute predictions.
                <br />
                - Your files and drawings are processed entirely in-memory and are not persisted, stored, or logged permanently.
                <br />
                - No personally identifiable information (PII) is collected or shared.
              </p>

              <h2>4. Limitation of Liability</h2>
              <p>
                This software is provided "as is" without warranty of any kind. The developers are not liable for any actions taken or decisions made in reliance on prediction results generated by this experimental AI model.
              </p>

              <h2>5. Technical Notes</h2>
              <p>
                Predictive accuracy depends heavily on input device quality, stylus vs. finger use, and screen size. Standardized digital tablet drawings provide the highest correlation to training data.
              </p>
            </div>
          </div>
        )}

        {/* Diagnostic Errors */}
        {error && (
          <div className="error-message">
            <Info size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
            <div>
              <strong>Error:</strong> {error}
            </div>
          </div>
        )}

        {/* Prediction Results */}
        {result && (
          <div className={`result-card ${result.prediction.toLowerCase()}`}>
            <div className="result-header">
              <span className="result-title">
                Diagnosis: {result.prediction}
              </span>
              <span className="result-confidence">
                Confidence: {(result.confidence * 100).toFixed(1)}%
              </span>
            </div>
            
            <div className="confidence-bar-bg">
              <div 
                className="confidence-bar-fill" 
                style={{ width: `${result.confidence * 100}%` }}
              ></div>
            </div>

            <div className="result-message">
              {result.prediction.toLowerCase() === 'parkinson' ? (
                <span>
                  The AI model detected tremor/motor signature matching Parkinson's patterns in the drawing. 
                  Please consult a medical professional for comprehensive diagnostics.
                </span>
              ) : (
                <span>
                  The drawing lines indicate healthy, controlled motor movements. The AI model has not detected 
                  substantial markers matching Parkinsonian tremor signatures.
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="disclaimer">
        Disclaimer: This AI Parkinson's Detector is a scientific demonstration/research tool. 
        It does not constitute certified medical diagnostics.
      </div>
    </div>
  );
}

export default App;
