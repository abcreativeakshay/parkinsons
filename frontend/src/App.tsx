import { useState, useRef, useEffect } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { UploadCloud, X, Activity, Undo2, RotateCcw, PenTool, FileImage, Info } from 'lucide-react';
import './index.css';

interface PredictionResult {
  prediction: string;
  confidence: number;
  raw_scores: number[];
}

type TabType = 'draw' | 'upload';
type GuideType = 'none' | 'spiral' | 'wave';

function App() {
  // Navigation & UI tabs
  const [activeTab, setActiveTab] = useState<TabType>('draw');
  
  // File Upload State
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  
  // Drawing Canvas State
  const [paths, setPaths] = useState<Array<Array<{ x: number; y: number }>>>([]);
  const [guide, setGuide] = useState<GuideType>('spiral');

  
  // Loading & Results
  const [loading, setLoading] = useState<boolean>(false);
  const [result, setResult] = useState<PredictionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState<boolean>(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const currentPathRef = useRef<Array<{ x: number; y: number }>>([]);
  const isDrawingRef = useRef<boolean>(false);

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

    paths.forEach(path => {
      if (path.length < 1) return;
      ctx.beginPath();
      ctx.moveTo(path[0].x, path[0].y);
      for (let i = 1; i < path.length; i++) {
        ctx.lineTo(path[i].x, path[i].y);
      }
      ctx.stroke();
    });
  };

  // Redraw canvas whenever paths or guidelines change
  useEffect(() => {
    if (activeTab === 'draw') {
      renderCanvas(true);
    }
  }, [paths, guide, activeTab]);

  const getCoordinates = (e: any) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    
    const rect = canvas.getBoundingClientRect();
    
    // Handle touch events
    if (e.touches && e.touches.length > 0) {
      return {
        x: e.touches[0].clientX - rect.left,
        y: e.touches[0].clientY - rect.top
      };
    }
    
    // Handle mouse events
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
  };

  const startDrawing = (e: any) => {
    e.preventDefault();
    const coords = getCoordinates(e);
    isDrawingRef.current = true;
    currentPathRef.current = [coords];

    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.strokeStyle = '#202124';
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(coords.x, coords.y);
        ctx.lineTo(coords.x, coords.y);
        ctx.stroke();
      }
    }
  };

  const drawStroke = (e: any) => {
    if (!isDrawingRef.current) return;
    e.preventDefault();
    const coords = getCoordinates(e);
    
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.strokeStyle = '#202124';
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        const lastPoint = currentPathRef.current[currentPathRef.current.length - 1];
        ctx.moveTo(lastPoint.x, lastPoint.y);
        ctx.lineTo(coords.x, coords.y);
        ctx.stroke();
      }
    }
    
    currentPathRef.current.push(coords);
  };

  const stopDrawing = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    
    if (currentPathRef.current.length > 0) {
      setPaths(prev => [...prev, currentPathRef.current]);
    }
    currentPathRef.current = [];
  };

  const handleUndo = () => {
    setPaths(prev => prev.slice(0, -1));
    setResult(null);
    setError(null);
  };

  const handleClearCanvas = () => {
    setPaths([]);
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
