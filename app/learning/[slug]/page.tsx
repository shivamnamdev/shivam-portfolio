'use client';
import { SITE_URL } from "@/lib/siteUrl";
import { useState, useEffect, useRef, use } from 'react';
import { useUser, UserButton } from '@clerk/nextjs';
import Navbar from '@/components/Navbar';
import CourseDenied from '@/components/learning/CourseDenied';
import Banners from '@/components/Banners';

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

import Footer from '@/components/Footer';
import { PlayCircle, CheckCircle, CheckCircle2, Lock, ChevronLeft, ChevronRight, Loader2, Clock, MessageCircle, AlignLeft, Send, Code, Code2, BookOpen, Download, TerminalSquare, Award, FileCheck, Eye, RefreshCw, X, Plus, FileText, ThumbsUp, Share2 } from 'lucide-react';
import Link from 'next/link';
import Editor from '@monaco-editor/react';
import { motion, AnimatePresence } from 'framer-motion';
import GitGraphVisualizer from '@/components/GitGraphVisualizer';
import { ADMIN_EMAIL } from '@/lib/admin';
import { isGradedExam } from '@/lib/examRule';
import { examResultView, PASS_MARK, MAX_ATTEMPTS } from '@/lib/examResult';
import ExamResultModal, { type ExamResultData } from '@/components/learning/ExamResultModal';
import { canViewSolution, hasCode, NO_CODE_MESSAGE } from '@/lib/labRules';
import { hideAmd } from '@/lib/amdGuard';
import { hasMeaningfulDraft, hasRealCode } from '@/lib/labDraft';
import { buildReviewSteps } from '@/lib/labReview';
import { advanceStarter, initialStarter, parseStarterSteps, type StarterStep } from '@/lib/labStarter';
import { PREVIEW_BANNER, PREVIEW_BLOCKED, contentUrl, isDraftPreview } from '@/lib/learnerPreview';

// XP is recomputed server-side from progress rows; fire-and-forget after progress changes.
const syncXp = () => fetch('/api/xp/sync', { method: 'POST' }).catch(() => {});

// The learner tables are written by server routes (the browser has no database access to them).
const postJson = async (url: string, body: unknown) => {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) throw new Error(data.error || 'Request failed');
  return data;
};

function formatYouTubeDuration(duration: string) {
  const match = duration.match(/PT(\d+H)?(\d+M)?(\d+S)?/);
  if (!match) return "0:00";
  const hours = parseInt(match[1]) || 0;
  const minutes = parseInt(match[2]) || 0;
  const seconds = parseInt(match[3]) || 0;
  if (hours > 0) return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export default function CoursePlayerPage(props: { params: Promise<{ slug: string }> }) {
  const params = use(props.params);
  const { user, isLoaded } = useUser();
  const isAdmin = user?.primaryEmailAddress?.emailAddress === ADMIN_EMAIL;
  // The admin's preview from the curriculum editor: the unpublished draft, read only (nothing below writes while it is on).
  const [previewFlag, setPreviewFlag] = useState<string | null | undefined>(undefined);   // undefined until the address has been read
  useEffect(() => { setPreviewFlag(new URLSearchParams(window.location.search).get('preview')); }, []);
  const preview = isDraftPreview(isAdmin, previewFlag);
  const siteOrigin = typeof window !== 'undefined' ? window.location.origin : SITE_URL;
  const [hasAccess, setHasAccess] = useState(false);
  const [isVerifying, setIsVerifying] = useState(true);
  
  const [playlist, setPlaylist] = useState<any[]>([]);
  const [activeVideo, setActiveVideo] = useState<any>(null);
  const [lastPlaybackTime, setLastPlaybackTime] = useState(0);
  const savedPlaybackTimeRef = useRef<number>(0);
  const playerRef = useRef<any>(null);
  const timeUpdateIntervalRef = useRef<number | null>(null);
  const STORAGE_KEY = `course-player-${params.slug}`;
  const assignmentSubmissionsRef = useRef<Record<string, string>>({});

  const getSavedPlayerState = () => {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as { videoId?: string; timestamp?: number } | null;
    } catch {
      return null;
    }
  };

  const savePlayerState = (videoId: string, timestamp: number) => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ videoId, timestamp })
    );
  };

  const getAssignmentDraftKey = (videoId: string) => `${STORAGE_KEY}-assignment-${videoId}`;


  const syncCurrentStepFiles = (nextFiles: Record<string, string>, stepIndex = currentStepIndex) => {
    setStepFiles(prev => {
      const updated = [...prev];
      while (updated.length <= stepIndex) updated.push({ "main.py": "" });
      updated[stepIndex] = nextFiles;
      return updated;
    });
  };

  const parseSubmittedCode = (submitted: string) => {
    // Attempt to parse the submitted plain-text payload back into an array of step file maps
    try {
      // If it's the multi-step format with step headers
      if (/^# === Step \d+ ===/m.test(submitted)) {
        const parts = submitted.split(/# === Step \d+ ===\n/g).map(s => s.trim()).filter(Boolean);
        const out: Record<string,string>[] = parts.map(part => {
          const obj: Record<string,string> = {};
          const fileRegex = /# --- File: (.+?) ---\n([\s\S]*?)(?=(# --- File:|$))/g;
          let m: RegExpExecArray | null;
          while ((m = fileRegex.exec(part)) !== null) {
            const name = m[1].trim();
            const content = m[2] || '';
            obj[name] = content;
          }
          // fallback: if no file markers, put whole part into main.py
          if (Object.keys(obj).length === 0) obj['main.py'] = part;
          return obj;
        });
        return out;
      }

      // carryOver or single-step format: parse files across the whole string
      const singleObj: Record<string,string> = {};
      const fileRegex = /# --- File: (.+?) ---\n([\s\S]*?)(?=(# --- File:|$))/g;
      let m2: RegExpExecArray | null;
      while ((m2 = fileRegex.exec(submitted)) !== null) {
        singleObj[m2[1].trim()] = m2[2] || '';
      }
      if (Object.keys(singleObj).length > 0) return [singleObj];

      // otherwise return as single main.py
      return [{ 'main.py': submitted }];
    } catch (e) {
      return [{ 'main.py': submitted }];
    }
  };
  
  const [completedVideos, setCompletedVideos] = useState<string[]>([]);
  const [completedAssignments, setCompletedAssignments] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isMarking, setIsMarking] = useState(false);
  
  const [activeTab, setActiveTab] = useState<'description' | 'qa' | 'practice' | 'visualize' | 'materials'>('description');
  const [comments, setComments] = useState<any[]>([]);
  const [newComment, setNewComment] = useState("");
  const [isPosting, setIsPosting] = useState(false);

  const [likesCount, setLikesCount] = useState(0);
  const [hasLiked, setHasLiked] = useState(false);

  const [files, setFiles] = useState<Record<string, string>>({ "main.py": "" });
  const [activeFile, setActiveFile] = useState("main.py");
  const [stepFiles, setStepFiles] = useState<Record<string, string>[]>([]); 
  
  const [output, setOutput] = useState("");
  const [examResult, setExamResult] = useState<ExamResultData | null>(null);   // the window shown after an exam submission (SCP-115)
  const [isRunningCode, setIsRunningCode] = useState(false);
  const [isFetchingCode, setIsFetchingCode] = useState(false);
  const [isSubmittingAssignment, setIsSubmittingAssignment] = useState(false);
  const [isAskingAI, setIsAskingAI] = useState(false);
  const [aiResponse, setAiResponse] = useState<string | null>(null);
  
  const [examStatus, setExamStatus] = useState({ is_passed: false, attempts_used: 0 });
  const [toastConfig, setToastConfig] = useState<{show: boolean, title: string, desc: string, type: 'success'|'error'}>({ show: false, title: "", desc: "", type: "success" });
  
  const [officialSolutionSteps, setOfficialSolutionSteps] = useState<string[]>([]);
  const [showSolutionModal, setShowSolutionModal] = useState(false);
  const solutionCloseRef = useRef<HTMLButtonElement>(null);
  // SCP-32: the solution window closes with Esc and keyboard focus starts on its close button (the code editor inside would trap Tab)
  useEffect(() => {
    if (!showSolutionModal) return;
    solutionCloseRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setShowSolutionModal(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showSolutionModal]);
 
  const [showSuccessOverlay, setShowSuccessOverlay] = useState(false);

  // 🚨 THE FIX: Changed from a single string to an Array of strings!
  const [expectedOutcomeSteps, setExpectedOutcomeSteps] = useState<string[]>([]);
  const [showOutcomeModal, setShowOutcomeModal] = useState(false);
  
  const [assignmentSteps, setAssignmentSteps] = useState<string[]>([]);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  // carry-over labs: the starter file read step by step, and which steps have already added their starter (docs/architecture/lab-starter-carryover.md)
  const [starterSteps, setStarterSteps] = useState<StarterStep[]>([]);
  const [appliedStarter, setAppliedStarter] = useState<number[]>([0]);
  const [assignmentSubmissions, setAssignmentSubmissions] = useState<Record<string, string>>({});

  const [pyodide, setPyodide] = useState<any>(null);
  const [isPyodideLoading, setIsPyodideLoading] = useState(true);
  // The completion provider is registered once, when the editor mounts, and often before Python has loaded: it must read
  // the current Pyodide through this ref, not the value its closure saw at mount time (SCP-132).
  const pyodideRef = useRef<any>(null);
  pyodideRef.current = pyodide;

  // The title and whether a live class exists come from the server with the lessons (the live link itself never reaches this page).
  const [courseDetails, setCourseDetails] = useState<{ title: string; hasLiveLink: boolean } | null>(null);
  const activeAssignment = activeVideo?.githubAssignment;
  const activeLabType = activeAssignment?.labType === "git" ? "git" : "python";
  const isGitLab = activeLabType === "git";
  const isPythonLab = activeLabType === "python";
  const [gitCommandInput, setGitCommandInput] = useState("");
  const [gitCommandHistory, setGitCommandHistory] = useState<string[]>([]);
  const [gitRepoState, setGitRepoState] = useState<Record<string, any>>({
    branch: "main",
    staged: [],
    modified: [],
    commits: []
  });

  const resetGitLabState = () => {
    setGitCommandInput("");
    setGitCommandHistory([]);
    setGitRepoState({
    branch: "main",
    staged: [],
    modified: [],
    commits: []
    });
    };

  const showToast = (title: string, desc: string, type: 'success' | 'error' = 'success') => {
    setToastConfig({ show: true, title, desc, type });
    setTimeout(() => setToastConfig(prev => ({ ...prev, show: false })), 5000);
  };

  useEffect(() => {
    if (isGitLab) {
      setIsPyodideLoading(false);
      return;
    }
    // Python is loaded once per tab and kept on window as a promise: a lesson page opened again through in-app links
    // reuses it instead of finding window.loadPyodide already set and never getting Python (SCP-133).
    const w = window as any;
    if (!w.__shivamPyodideReady) {
      w.__shivamPyodideReady = new Promise((resolve, reject) => {
      // SCP-140: pyodide.js is fetched and run as an inline script with Monaco's `define.amd` hidden for that one synchronous run, so its bundled
      // error-stack-parser does not register through Monaco's AMD loader (which then requests /learning/stackframe.js from our server).
      const onLoaded = async (restoreAmd: () => void) => {
        try {
          let py: any;
          try { py = await (window as any).loadPyodide({ indexURL: "https://cdn.jsdelivr.net/pyodide/v0.25.0/full/" }); }
          finally { restoreAmd(); }   // loadPyodide adds pyodide.asm.js as a script too, so the loader stays hidden until it is done
          // 🚨 THE FIX: Install Jedi and create our secret autocomplete function!
          await py.loadPackage("micropip");
          const micropip = py.pyimport("micropip");
          await micropip.install("jedi");
          
          await py.runPythonAsync(`
          import jedi
          import json

          def get_completions(code, line, column):
              try:
                  script = jedi.Script(code)
                  completions = script.complete(line, column)
                  # Convert Jedi completions into a JSON array for our React frontend
                  results = [{"label": c.name, "type": c.type, "doc": c.docstring()} for c in completions]
                  return json.dumps(results)
              except Exception as e:
                  return "[]"
                    `);
          resolve(py);
        } catch (err) { reject(err); }
      };
      fetch("https://cdn.jsdelivr.net/pyodide/v0.25.0/full/pyodide.js")
        .then((res) => { if (!res.ok) throw new Error(`pyodide.js ${res.status}`); return res.text(); })
        .then((code) => {
          const script = document.createElement("script");
          script.text = code;
          const restoreAmd = hideAmd(window as any);
          try { document.body.appendChild(script); } catch (e) { restoreAmd(); throw e; }
          return onLoaded(restoreAmd);
        })
        .catch(reject);
      });
    }
    let cancelled = false;
    w.__shivamPyodideReady.then((py: any) => {
      if (cancelled) return;
      setPyodide(py);
      setIsPyodideLoading(false);
    }).catch((err: unknown) => {
      console.error("Failed to load Pyodide or Jedi:", err);
      w.__shivamPyodideReady = undefined;   // the next visit tries again
    });
    return () => { cancelled = true; };
  }, [isGitLab]);

  useEffect(() => {
    async function verifyAccess() {
      if (!isLoaded) return;

      if (!user?.id) {
        setHasAccess(false);
        setIsVerifying(false);
        return;
      }

      if (isAdmin) {
        setHasAccess(true);
        setIsVerifying(false);
        return;
      }

      try {
        const res = await fetch('/api/learning/enrollments');
        const data = await res.json();
        setHasAccess(!!data.success && data.slugs.includes(params.slug));
      } catch (err) {
        setHasAccess(false);
      } finally {
        setIsVerifying(false);
      }
    }

    setIsVerifying(true);
    verifyAccess();
  }, [isLoaded, isAdmin, params.slug, user?.id]);

  // `videoId`: the lesson being opened. The caller passes it because `activeVideo` is still the previous value (null on a reload) when this runs (SCP-48).
  const loadGithubAssignment = async (assignmentObj: any, fallbackSubmission?: string, videoId?: string) => {
    const lessonId = videoId ?? activeVideo?.id;
    setIsFetchingCode(true);
    try {
      const response = await fetch(`${assignmentObj.rawUrl}?t=${Date.now()}`);
      if (!response.ok) throw new Error("Failed to fetch assignment");
      const rawText = await response.text();
      
      const steps = rawText.split(/^\s*-{3,}\s*$/gm).map(s => s.trim()).filter(s => s.length > 0);
      const finalSteps = steps.length > 0 ? steps : [rawText];
      
      setAssignmentSteps(finalSteps);
      setCurrentStepIndex(0);

      let starterCodeSteps = ["# Write your Python code below:\n\n"];
      let carrySteps: StarterStep[] = [];
      if (assignmentObj.starterCodeUrl) {
        try {
          const starterRes = await fetch(`${assignmentObj.starterCodeUrl}?t=${Date.now()}`);
          if (starterRes.ok) {
            const rawStarter = await starterRes.text();
            const parsedStarter = rawStarter.split(/^#\s*-{10,}\s*$/gm).map(s => s.trim()).filter(s => s.length > 0);
            if (parsedStarter.length > 0) starterCodeSteps = parsedStarter;
            if (assignmentObj.carryOverCode) carrySteps = parseStarterSteps(rawStarter);
          }
        } catch (e) {}
      }

      setStarterSteps(carrySteps);

      let supportingWorkspace: Record<string, string> = {};
      if (assignmentObj.supportingFiles) {
        for (const file of assignmentObj.supportingFiles) {
          try {
            const res = await fetch(`${file.rawUrl}?t=${Date.now()}`);
            supportingWorkspace[file.filename] = await res.text();
          } catch (err) {}
        }
      }
      
      const initialFilesArray: Record<string, string>[] = Array.from({ length: finalSteps.length }, (_, idx) => ({ 
        ...supportingWorkspace,
        "main.py": carrySteps.length > 0 ? initialStarter(carrySteps) : (starterCodeSteps[idx] || starterCodeSteps[0] || "# Write your Python code below:\n\n")
      }));

      // Prefer local draft (from localStorage) if available, otherwise restore from DB submission if present
      let finalFilesArray = initialFilesArray;
      let restoredStepIndex = 0;
      let savedApplied: number[] | null = null;
      try {
        if (typeof window !== 'undefined' && lessonId) {
          const draftKey = getAssignmentDraftKey(lessonId);
          const rawDraft = window.localStorage.getItem(draftKey);
          if (rawDraft) {
            const parsed = JSON.parse(rawDraft);
            if (hasMeaningfulDraft(parsed?.stepFiles)) {
              finalFilesArray = parsed.stepFiles;
              restoredStepIndex = typeof parsed.currentStepIndex === 'number' ? parsed.currentStepIndex : 0;
              if (Array.isArray(parsed.appliedStarterSteps)) savedApplied = parsed.appliedStarterSteps.filter((n: unknown) => Number.isInteger(n));
            } else {
              const savedSubmission = fallbackSubmission ?? (lessonId ? assignmentSubmissionsRef.current[lessonId] : null);
              if (savedSubmission) {
                const parsedFromDb = parseSubmittedCode(savedSubmission);
                if (Array.isArray(parsedFromDb) && parsedFromDb.length > 0) {
                  finalFilesArray = parsedFromDb.length === initialFilesArray.length ? parsedFromDb : parsedFromDb.slice(0, initialFilesArray.length).concat(initialFilesArray.slice(parsedFromDb.length));
                }
              }
            }
          } else {
            const savedSubmission = fallbackSubmission ?? (lessonId ? assignmentSubmissionsRef.current[lessonId] : null);
            if (savedSubmission) {
              const parsedFromDb = parseSubmittedCode(savedSubmission);
              if (Array.isArray(parsedFromDb) && parsedFromDb.length > 0) {
                finalFilesArray = parsedFromDb.length === initialFilesArray.length ? parsedFromDb : parsedFromDb.slice(0, initialFilesArray.length).concat(initialFilesArray.slice(parsedFromDb.length));
              }
            }
          }
        }
      } catch (e) {
        // ignore draft parse errors
      }

      setStepFiles(finalFilesArray);
      setCurrentStepIndex(restoredStepIndex);
      setAppliedStarter(savedApplied ?? Array.from({ length: Math.max(0, restoredStepIndex) + 1 }, (_, i) => i));
      setFiles(finalFilesArray[Math.max(0, restoredStepIndex)] || finalFilesArray[0] || initialFilesArray[0]);
      setActiveFile("main.py");

      if (assignmentObj.solutionUrl) {
        const solRes = await fetch(`${assignmentObj.solutionUrl}?t=${Date.now()}`);
        if (solRes.ok) {
          const rawSol = await solRes.text();
          const solSteps = rawSol.split(/^#\s*-{10,}\s*$/gm).map(s => s.trim()).filter(s => s.length > 0);
          setOfficialSolutionSteps(solSteps.length > 0 ? solSteps : [rawSol]);
        } else {
          setOfficialSolutionSteps(["# Official solution file could not be loaded."]);
        }
      } else {
        setOfficialSolutionSteps([]);
      }

      // 🚨 THE FIX: Fetch Expected Outcome and SPLIT IT into steps!
      if (assignmentObj.expectedOutcomeUrl) {
        const outRes = await fetch(`${assignmentObj.expectedOutcomeUrl}?t=${Date.now()}`);
        if (outRes.ok) {
          const rawOut = await outRes.text();
          // Split using the exact same logic as your solutions/assignments
          const outSteps = rawOut.split(/^#\s*-{10,}\s*$/gm).map(s => s.trim()).filter(s => s.length > 0);
          setExpectedOutcomeSteps(outSteps.length > 0 ? outSteps : [rawOut]);
        } else {
          setExpectedOutcomeSteps(["# Expected outcome file could not be loaded."]);
        }
      } else {
        setExpectedOutcomeSteps([]);
      }

    } catch (error) {
      setAssignmentSteps(["Error loading assignment instructions from GitHub."]);
      setStepFiles([{ "main.py": "" }]);
      setFiles({ "main.py": "" });
      setOfficialSolutionSteps([]);
      setExpectedOutcomeSteps([]);
    } finally {
      setIsFetchingCode(false);
    }
  };

  const loadGitLabAssignment = async (assignmentObj: any) => {
  setIsFetchingCode(true);
  console.log("🔍 Attempting to load Git assignment:", assignmentObj);
  try {
    // Fetch instructions
    if (assignmentObj.instructionsUrl) {
      console.log("📥 Fetching instructions from:", assignmentObj.instructionsUrl);
      const instructRes = await fetch(`${assignmentObj.instructionsUrl}?t=${Date.now()}`);
      console.log("📦 Response status:", instructRes.status);
      if (instructRes.ok) {
        const rawInstructions = await instructRes.text();
        console.log("✅ Raw instructions fetched:", rawInstructions.substring(0, 100));
        const steps = rawInstructions.split(/^---+$/gm).map(s => s.trim()).filter(s => s.length > 0);
        setAssignmentSteps(steps.length > 0 ? steps : [rawInstructions]);
      } else {
        console.error("❌ Failed to fetch instructions, status:", instructRes.status);
        setAssignmentSteps(["Error loading Git lab instructions."]);
      }
    }
    // ... rest of function
  } catch (error) {
    console.error("💥 Error in loadGitLabAssignment:", error);
    setAssignmentSteps(["Error loading Git lab assignment."]);
  } finally {
    setIsFetchingCode(false);
  }
};

  useEffect(() => {
    assignmentSubmissionsRef.current = assignmentSubmissions;
  }, [assignmentSubmissions]);

  useEffect(() => {
    if (!activeVideo) return;
    const savedState = getSavedPlayerState();
    if (savedState && savedState.videoId === activeVideo.id && typeof savedState.timestamp === 'number') {
      savedPlaybackTimeRef.current = savedState.timestamp;
      setLastPlaybackTime(savedState.timestamp);
    } else {
      savedPlaybackTimeRef.current = 0;
      setLastPlaybackTime(0);
    }
  }, [activeVideo]);

  // Autosave assignment drafts to localStorage per video
  useEffect(() => {
    // SCP-48: not while the assignment is still loading, or the editor's default content overwrites the learner's saved draft before it is read
    if (typeof window === 'undefined' || !activeVideo || !activeVideo.githubAssignment || assignmentSteps.length === 0 || isFetchingCode) return;
    // the plain template is not a draft: saving it would hide a starter file that is added later
    if (!hasMeaningfulDraft(stepFiles) && !hasRealCode(files['main.py'])) return;
    try {
      const draftKey = getAssignmentDraftKey(activeVideo.id);
      const payload = { stepFiles, currentStepIndex, appliedStarterSteps: appliedStarter };
      window.localStorage.setItem(draftKey, JSON.stringify(payload));
    } catch (e) {}
  }, [stepFiles, currentStepIndex, appliedStarter, activeVideo, assignmentSteps.length, files, isFetchingCode]);

  useEffect(() => {
    if (!activeVideo) return;
    savePlayerState(activeVideo.id, lastPlaybackTime);
  }, [activeVideo, lastPlaybackTime]);

  useEffect(() => {
    if (typeof window === 'undefined' || !activeVideo) return;

    const clearTimeInterval = () => {
      if (timeUpdateIntervalRef.current !== null) {
        window.clearInterval(timeUpdateIntervalRef.current);
        timeUpdateIntervalRef.current = null;
      }
    };

    const onPlayerStateChange = (event: any) => {
      const player = event.target;
      if (!player) return;
      const state = window.YT?.PlayerState;
      if (event.data === state?.PLAYING) {
        clearTimeInterval();
        timeUpdateIntervalRef.current = window.setInterval(() => {
          const time = player.getCurrentTime();
          setLastPlaybackTime(Math.max(0, time));
        }, 5000);
      } else if (
        event.data === state?.PAUSED ||
        event.data === state?.ENDED ||
        event.data === state?.CUED
      ) {
        clearTimeInterval();
        const time = player.getCurrentTime();
        setLastPlaybackTime(Math.max(0, time));
      }
    };

    const createPlayer = () => {
      if (!window.YT?.Player) return;
      
      // 🚨 THE FIX: Make sure playerRef exists AND the function has been attached by YouTube!
      if (playerRef.current && typeof playerRef.current.loadVideoById === 'function') {
        playerRef.current.loadVideoById({
          videoId: activeVideo.youtubeId,
          startSeconds: savedPlaybackTimeRef.current || 0,
        });
        return;
      }

      playerRef.current = new window.YT.Player('course-player-iframe', {
        videoId: activeVideo.youtubeId,
        playerVars: {
          rel: 0,
          modestbranding: 1,
          origin: siteOrigin,
          start: savedPlaybackTimeRef.current || 0,
        },
        events: {
          onReady: (event: any) => {
            const time = savedPlaybackTimeRef.current || 0;
            if (time > 0) {
              event.target.seekTo(time, true);
            }
          },
          onStateChange: onPlayerStateChange,
        },
      });
    };

    const existingScript = document.getElementById('youtube-iframe-api');
    if (!existingScript) {
      const script = document.createElement('script');
      script.id = 'youtube-iframe-api';
      script.src = 'https://www.youtube.com/iframe_api';
      document.body.appendChild(script);
      (window as any).onYouTubeIframeAPIReady = createPlayer;
    } else if (window.YT?.Player) {
      createPlayer();
    }

    return () => {
      clearTimeInterval();
    };
  }, [activeVideo, siteOrigin]);

  useEffect(() => {
    async function loadCourseData() {
      if (!isLoaded || !user?.id || isVerifying || !hasAccess || previewFlag === undefined) return;
      try {
        const contentRes = await fetch(contentUrl(params.slug, preview));
        const content = await contentRes.json();
        if (!content.success) throw new Error(content.error || 'Could not load the course');
        setCourseDetails({ title: content.title, hasLiveLink: !!content.hasLiveLink });
        const courseModules: any[] = content.modules || [];
        const allVideoIds = courseModules.flatMap(m => m.videoIds ||[]);
        const allItemIds = courseModules.flatMap(m => m.videoIds ||[]);
        
        // 🚨 NEW: Filter out Standalone Document IDs so we don't crash YouTube!
        const ytVideoIds = allItemIds.filter(id => !id.startsWith('doc-'));

        // the preview shows the course as a new learner sees it: no stored progress is read
        const progress = preview ? { success: true, completedVideoIds: [], completedAssignmentIds: [], assignments: {}, exam: null } : await (await fetch(`/api/learning/progress?courseSlug=${encodeURIComponent(params.slug)}`)).json();
        if (!progress.success) throw new Error(progress.error || 'Could not load progress');

        setCompletedVideos(progress.completedVideoIds);
        setCompletedAssignments(progress.completedAssignmentIds);
        // Previous submissions by video id, for fast restore
        const submissionMap: Record<string, string> = progress.assignments;
        assignmentSubmissionsRef.current = submissionMap;
        setAssignmentSubmissions(submissionMap);
        if (progress.exam) setExamStatus({ is_passed: progress.exam.is_passed, attempts_used: progress.exam.attempts_used });

        if (allItemIds.length === 0) {
          setPlaylist(courseModules.map(m => ({ moduleTitle: m.moduleTitle, videos:[] })));
          setIsLoading(false);
          return;
        }
         // Fetch YouTube Data only for YT videos
        const ytDataMap: Record<string, any> = {};
        if (ytVideoIds.length > 0) {
          const apiKey = process.env.NEXT_PUBLIC_YOUTUBE_API_KEY;
          // SCP-47: if YouTube cannot be reached the lessons still list, with fallback titles ("Lesson n")
          try {
            const ytRes = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id=${ytVideoIds.join(',')}&key=${apiKey}`);
            const ytData = await ytRes.json();
            if (ytData.items) {
              ytData.items.forEach((item: any) => {
                ytDataMap[item.id] = { title: item.snippet.title, duration: formatYouTubeDuration(item.contentDetails.duration), description: item.snippet.description };
              });
            }
          } catch (err) {
            console.error("YouTube details could not be loaded, using fallback titles:", err);
          }
        }

        // 🚨 ENRICH BOTH YOUTUBE AND STANDALONE DOCUMENTS

        const enrichedModules = courseModules.map((module) => ({
          moduleTitle: module.moduleTitle,
          isAdvancedModule: module.isAdvancedModule || false, // 🚨 Capture the flag
          videos: module.videoIds.map((id: string, index:  number) => {
            const isDoc = id.startsWith('doc-');
            const docData = isDoc && module.resources ? module.resources[id] : null;

            return {

            id: id,
            type: isDoc ? 'document' : 'video', // New type flag
            title: isDoc ? (docData?.title || `Document ${index + 1}`) : (ytDataMap[id]?.title || `Lesson ${index + 1}`),
            duration: isDoc ? (docData?.duration || "Read") : (ytDataMap[id]?.duration || "--:--"),
            description: isDoc ? (docData?.description || "Document resource.") : (ytDataMap[id]?.description || "No description available."),
            youtubeId: isDoc ? null : id,
            docUrl: isDoc ? docData?.url : null,
            githubAssignment: module.githubAssignments ? module.githubAssignments[id] : null,
            practice: module.practice?.[id] ?? null, // "Practice this lesson": a live Open Labs challenge, resolved on the server (L7)
            attachedMaterials: !isDoc && module.resources ? module.resources[id] : null, // Option 1 Attached Materials  
            // title: ytDataMap[id]?.title || `Lesson ${index + 1}`,
            // duration: ytDataMap[id]?.duration || "--:--",
            // description: ytDataMap[id]?.description || "No description available.",
            // youtubeId: id,
            // githubAssignment: module.githubAssignments ? module.githubAssignments[id] : null,
            isAdvanced: module.isAdvancedModule || false // 🚨 Pass it down to every video in the module
            };
          })
        }));

        setPlaylist(enrichedModules);
        if (enrichedModules.length > 0 && enrichedModules[0].videos.length > 0) {
          const urlParams = new URLSearchParams(window.location.search);
          const videoParam = urlParams.get('v');
          const savedState = getSavedPlayerState();
          
          let targetVideo = null;
          if (videoParam) {
            for (const mod of enrichedModules) {
              const found = mod.videos.find((v: any) => v.id === videoParam);
              if (found) { targetVideo = found; break; }
            }
          }

          if (!targetVideo && savedState?.videoId) {
            for (const mod of enrichedModules) {
              const found = mod.videos.find((v: any) => v.id === savedState.videoId);
              if (found) { targetVideo = found; break; }
            }
          }
          
          const initialVideo = targetVideo || enrichedModules[0].videos[0];
          setActiveVideo(initialVideo);
          
          if (initialVideo.githubAssignment) {
            if (initialVideo.githubAssignment.labType === "git") {
              resetGitLabState();
              setAssignmentSteps(["Git lab ready. Start with a command below."]);
              loadGitLabAssignment(initialVideo.githubAssignment);
            } else {
              loadGithubAssignment(initialVideo.githubAssignment, submissionMap[initialVideo.id], initialVideo.id);
            }
          }
        }
      } catch (error) {
        console.error("Error loading course:", error);
      } finally {
        setIsLoading(false);
      }
    }
    loadCourseData();
  },[hasAccess, isLoaded, isVerifying, params.slug, user?.id, preview, previewFlag]);

  const refreshCommentsAndLikes = async (videoId?: string) => {
    const targetVideoId = videoId ?? activeVideo?.id;
    if (!targetVideoId || activeVideo?.type === 'document') {
      setComments([]);
      setLikesCount(0);
      setHasLiked(false);
      return;
    }

    try {
      const socialRes = await fetch(`/api/learning/social?videoId=${encodeURIComponent(targetVideoId)}`);
      const social = await socialRes.json();
      if (!social.success) throw new Error(social.error || 'Could not load Q&A');

      setComments(social.comments);
      setLikesCount(social.likesCount);
      setHasLiked(social.hasLiked);
    } catch (error) {
      console.error('Failed to load Q&A data:', error);
      setComments([]);
      setLikesCount(0);
      setHasLiked(false);
    }
  };

  useEffect(() => {
    if (!activeVideo) {
      setComments([]);
      setLikesCount(0);
      setHasLiked(false);
      return;
    }

    refreshCommentsAndLikes(activeVideo.id);
  }, [activeVideo, user?.id]);

  const handleVideoChange = (video: any) => {
    if (activeVideo?.id === video.id) 
      return;
    const isLockedAdvanced = video.isAdvanced && !examStatus.is_passed && !isAdmin;
    
    if (isLockedAdvanced) {
      alert("🔒 This advanced lesson is locked! You must pass the Final Exam with 80% or higher to unlock it.");
      return;
    }

    setActiveVideo(video);
    setOutput(""); 
    setAiResponse(null);
    setActiveTab('description'); 
    setAssignmentSteps([]);
    setCurrentStepIndex(0);
    setOfficialSolutionSteps([]);
    setExpectedOutcomeSteps([]); // 🚨 Reset on video change
    setHasLiked(false);
    setLikesCount(0);
    
    if (video.githubAssignment) {
      if (video.githubAssignment.labType === "git") {
        resetGitLabState();
        setAssignmentSteps(["Loading instructions..."]);
        loadGitLabAssignment(video.githubAssignment);
      } else {
        setAssignmentSteps(["Loading instructions..."]);
        setFiles({ "main.py": "# Loading workspace..." });
        setActiveFile("main.py");
        loadGithubAssignment(video.githubAssignment, assignmentSubmissionsRef.current[video.id], video.id);
      }
    } else {
      setStepFiles([]);
      setFiles({ "main.py": "" });
      resetGitLabState();
    }
  };

  const handleStepChange = (newIndex: number) => {
    const isCarryOver = activeVideo?.githubAssignment?.carryOverCode;
    if (isCarryOver) {
      if (starterSteps.length > 0) {
        // the starter of each step is added under the learner's code the first time they reach it (blank or # @carry adds nothing)
        const next = advanceStarter({ steps: starterSteps, current: files['main.py'] ?? '', toIndex: newIndex, applied: appliedStarter });
        const nextFiles = next.code === (files['main.py'] ?? '') ? files : { ...files, 'main.py': next.code };
        if (next.applied.length !== appliedStarter.length) setAppliedStarter(next.applied);
        if (nextFiles !== files) setFiles(nextFiles);
        setStepFiles(prev => {
          const updated = [...prev];
          while (updated.length <= newIndex) updated.push({ "main.py": "" });
          updated[newIndex] = nextFiles;
          return updated;
        });
      }
      setCurrentStepIndex(newIndex);
      setOutput("");
      setAiResponse(null);
      return;
    }

    const persistedFiles = { ...files };
    setStepFiles(prev => {
      const updated = [...prev];
      while (updated.length <= currentStepIndex) updated.push({ "main.py": "" });
      updated[currentStepIndex] = persistedFiles;
      return updated;
    });

    const targetFiles = stepFiles[newIndex] || { "main.py": "# Write your Python code below:\n\n" };
    setFiles(targetFiles);
    setActiveFile("main.py");
    setCurrentStepIndex(newIndex);
    setOutput("");
    setAiResponse(null);
  };

  const handleAddFile = () => {
    const name = prompt("Enter file name (e.g., utils.py or data.txt):");
    if (name) {
      if (name in files) alert("A file with this name already exists.");
      else { setFiles(prev => ({ ...prev, [name]: "" })); setActiveFile(name); }
    }
  };

  const handleDeleteFile = (name: string) => {
    if (name === 'main.py') return alert("You cannot delete main.py!");
    if (confirm(`Are you sure you want to delete ${name}?`)) {
      const newFiles = { ...files };
      delete newFiles[name];
      setFiles(newFiles);
      if (activeFile === name) setActiveFile("main.py");
      if (pyodide) { try { pyodide.FS.unlink(name); } catch (e) {} }
    }
  };

  const toggleLike = async () => {
    if (!user || !activeVideo) return;
    if (preview) { showToast('Preview', PREVIEW_BLOCKED); return; }
    try {
      // Optimistic update, then settle on the server's answer (the call toggles the caller's like).
      setHasLiked(!hasLiked);
      setLikesCount(prev => prev + (hasLiked ? -1 : 1));
      const result = await postJson('/api/learning/like', { videoId: activeVideo.id });
      setHasLiked(result.liked);
      setLikesCount(result.likesCount);
    } catch (err) {
      await refreshCommentsAndLikes(activeVideo.id);
    }
  };

  const handleAdminShare = async () => {
    const shareUrl = `${siteOrigin}/share/${activeVideo.youtubeId}?t=${Date.now()}`;
    const shareText = `🚀 Ready to Master Python?\n\nCheck out this exclusive lesson: *${activeVideo?.title}* from Shivam Academy!\n\n🎓 Click here to watch the video directly:\n${shareUrl}\n\n💻 Enroll here to unlock the full platform, interactive labs, and the AI code tutor:\n${siteOrigin}/courses/${params.slug}`;
    if (navigator.share) { try { await navigator.share({ title: activeVideo?.title || "Shivam Academy", text: shareText }); } catch (err) {} } 
    else { navigator.clipboard.writeText(shareText); alert("Branded share message copied! Paste it in WhatsApp and wait 3 seconds for your thumbnail to appear!"); }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || !user || !activeVideo || activeVideo.type === 'document') return;
    if (preview) { showToast('Preview', PREVIEW_BLOCKED); return; }

    setIsPosting(true);
    const trimmedComment = newComment.trim();
    try {
      const { comment: insertedComment } = await postJson('/api/learning/comment', { videoId: activeVideo.id, content: trimmedComment });
      setComments((prev) => [insertedComment, ...prev.filter(item => item.id !== insertedComment.id)]);
      setNewComment('');
      await refreshCommentsAndLikes(activeVideo.id);
    } catch (error) {
      console.error('Failed to post question:', error);
      showToast('Error', 'Your question could not be posted. Please try again.', 'error');
    } finally {
      setIsPosting(false);
    }
  };

  const markAsComplete = async () => {
    if (!user || !activeVideo || isMarking || !hasAccess) return;
    if (preview) { showToast('Preview', PREVIEW_BLOCKED); return; }
    setIsMarking(true);
    try {
      await postJson('/api/learning/complete-video', { courseSlug: params.slug, videoId: activeVideo.id });
      setCompletedVideos(prev =>[...prev, activeVideo.id]);
      syncXp();
    } catch (err) {
      showToast("Error", "Could not mark this lesson as complete. Please try again.", "error");
    } finally { setIsMarking(false); }
  };

  const submitAssignment = async () => {
    if (!user || !activeVideo || isSubmittingAssignment || !hasAccess) return;
    if (preview) { showToast('Preview', PREVIEW_BLOCKED); return; }   // no submission, no exam attempt is stored

    const saveCurrentStepFiles = () => {
      const currentFiles = { ...files };
      setStepFiles(prev => {
        const updated = [...prev];
        while (updated.length <= currentStepIndex) updated.push({ "main.py": "" });
        updated[currentStepIndex] = currentFiles;
        return updated;
      });
      return currentFiles;
    };

    if (isGitLab) {
      setIsSubmittingAssignment(true);
      try {
        const studentName = user.fullName || user.firstName || user.primaryEmailAddress?.emailAddress || "Student";

        const gitSubmission = {
          labType: "git",
          commandHistory: gitCommandHistory,
          repoState: gitRepoState,
          currentStepIndex,
          assignmentTitle: activeVideo.githubAssignment?.title || activeVideo.title,
          submittedAt: new Date().toISOString()
        };

        const submittedCode = JSON.stringify(gitSubmission, null, 2);
        const result = await postJson('/api/learning/submit-assignment', {
          courseSlug: params.slug, videoId: activeVideo.id, submittedCode, kind: 'git',
          title: activeVideo.githubAssignment?.title || activeVideo.title
        });

        setAssignmentSubmissions(prev => ({ ...prev, [activeVideo.id]: submittedCode }));

        if (result.firstSubmission || !completedAssignments.includes(activeVideo.id)) {
          setCompletedAssignments(prev => prev.includes(activeVideo.id) ? prev : [...prev, activeVideo.id]);
          syncXp();
        }

        showToast("Success!", "Your Git lab state has been saved.", "success");
      } catch (err) {
        showToast("Error", "Failed to submit Git lab. Please try again.", "error");
      } finally {
        setIsSubmittingAssignment(false);
      }
      return;
    }

    const isExam = isGradedExam(activeVideo.githubAssignment);   // a new exam with no grader is submitted like an ordinary assignment

    if (isExam) {
      if (examStatus.attempts_used >= 5 && !examStatus.is_passed && !isAdmin) {
        showToast("Maximum Attempts Reached", "You have used all 5 attempts for this exam.", "error");
        return;
      }
      setIsSubmittingAssignment(true);
      setOutput("Running Full Exam Auto-Grader...");

      try {
        await pyodide.runPythonAsync(`
import sys
import io
sys.stdout = io.StringIO()
sys.stderr = io.StringIO()
        `);

        const currentFiles = saveCurrentStepFiles();
        const finalStepFiles = [...stepFiles];
        finalStepFiles[currentStepIndex] = currentFiles;
        const combinedCode = finalStepFiles.map(stepDict => Object.values(stepDict).join('\n\n')).join('\n\n');

        // Run the learner's program here first so input() pop-ups work as always, and record what they type.
        // The server runs the same program again with these answers and does the grading (scores are never sent from here).
        const typedAnswers: string[] = [];
        pyodide.globals.set("_exam_prompt", (message: string) => {
          const value = window.prompt(message);
          if (value !== null) typedAnswers.push(value);
          return value;
        });
        await pyodide.runPythonAsync(`
import builtins, sys, time
_exam_start = time.time()

def _exam_trace(frame, event, arg):
    if time.time() - _exam_start > 3.0:  # same 3 second watchdog as the Run button
        sys.settrace(None)
        raise TimeoutError("Infinite Loop Detected")
    return _exam_trace

def _exam_input(p=""):
    global _exam_start
    sys.stdout.write(str(p))
    sys.settrace(None)  # waiting for the learner is not computing time
    val = _exam_prompt(str(p))
    _exam_start = time.time()
    sys.settrace(_exam_trace)
    if val is None:
        sys.stdout.write("\\n")
        raise EOFError("EOF when reading a line")
    sys.stdout.write(val + "\\n")
    return val

builtins.input = _exam_input
sys.settrace(_exam_trace)
        `);
        try {
          await pyodide.runPythonAsync(combinedCode);
        } catch (e) {
        } finally {
          await pyodide.runPythonAsync(`sys.settrace(None)`);
        }

        setOutput("Your program finished. Sending it to the server to be graded...");
        const result = await postJson('/api/learning/exam-grade', { courseSlug: params.slug, files: finalStepFiles, inputs: typedAnswers });
        const score: number = result.score;
        const newAttempts = result.attempts_used;
        setOutput(result.report || "No report was produced.");
        setExamStatus({ is_passed: result.is_passed, attempts_used: newAttempts });

        if (score >= PASS_MARK) {
          showToast("🏆 EXAM PASSED!", `You scored ${score}%. All Advanced Videos are now unlocked!`, "success");
        } else {
          showToast("❌ Exam Failed", `You scored ${score}%. You need ${PASS_MARK}% to pass. Attempts left: ${Math.max(0, MAX_ATTEMPTS - newAttempts)}`, "error");
        }
        setExamResult({ score, view: examResultView(score, newAttempts, examStatus.is_passed), notes: Array.isArray(result.notes) ? result.notes : [], code: combinedCode });
      } catch (err) {
        showToast("Error", "Failed to grade exam. Try again.", "error");
      } finally {
        setIsSubmittingAssignment(false);
      }
      return;
    }

    setIsSubmittingAssignment(true);
    try {
      const isCarryOver = activeVideo?.githubAssignment?.carryOverCode;
      let combinedCode = "";

      const currentFiles = saveCurrentStepFiles();
      if (isCarryOver) {
        combinedCode = Object.entries(currentFiles).map(([name, cont]) => `# --- File: ${name} ---\n${cont}`).join('\n\n');
      } else {
        const finalStepFiles = [...stepFiles];
        finalStepFiles[currentStepIndex] = currentFiles;
        combinedCode = finalStepFiles.map((stepDict, idx) => {
          const safeDict = stepDict || { "main.py": "# No code provided" };
          const filesText = Object.entries(safeDict).map(([name, cont]) => `# --- File: ${name} ---\n${cont}`).join('\n\n');
          return `# === Step ${idx + 1} ===\n${filesText}`;
        }).join('\n\n');
      }

      if (!hasCode(combinedCode)) {   // SCP-56: nothing to submit, nothing saved, no XP
        showToast("Nothing to submit", NO_CODE_MESSAGE, "error");
        return;
      }

      const result = await postJson('/api/learning/submit-assignment', {
        courseSlug: params.slug, videoId: activeVideo.id, submittedCode: combinedCode,
        title: activeVideo.githubAssignment?.title || activeVideo.title
      });

      setAssignmentSubmissions(prev => ({ ...prev, [activeVideo.id]: combinedCode }));

      if (result.firstSubmission || !completedAssignments.includes(activeVideo.id)) {
        setCompletedAssignments(prev => prev.includes(activeVideo.id) ? prev : [...prev, activeVideo.id]);
        syncXp();
      }

      showToast("Success!", "Your code has been securely saved.", "success");
      if (officialSolutionSteps.length > 0) setShowSolutionModal(true);
    } catch (err) {
      showToast("Error", "Failed to submit assignment. Please try again.", "error");
    } finally {
      setIsSubmittingAssignment(false);
    }
  };

const runPythonCode = async () => {
    if (!files['main.py'].trim() || !pyodide) return;
    setIsRunningCode(true);
    setOutput("Running script...");
    try {
      await pyodide.runPythonAsync(`
import sys
import io
import builtins
import time
from js import prompt

sys.stdout = io.StringIO()
sys.stderr = io.StringIO()

_start_time = time.time()

# 1. Define the Watchdog
def _trace_calls(frame, event, arg):
    if time.time() - _start_time > 3.0: # 3 Second Timeout
        sys.settrace(None)
        raise TimeoutError("Infinite Loop Detected")
    return _trace_calls

# 2. Custom Input Handler
def custom_input(p=""):
    global _start_time
    sys.stdout.write(str(p))
    
    # 🚨 PAUSE THE WATCHDOG: Stop tracking time while waiting for the user!
    sys.settrace(None)
    
    val = prompt(str(p))
    
    # 🚨 RESET THE CLOCK & RESUME WATCHDOG
    _start_time = time.time()
    sys.settrace(_trace_calls)
    
    if val is None:
        sys.stdout.write("\\n")
        raise EOFError("EOF when reading a line")
    sys.stdout.write(val + "\\n")
    return val

builtins.input = custom_input

# 3. Start the Watchdog right before student code runs!
sys.settrace(_trace_calls)
      `);
      
      try {
        const pyodideFiles = pyodide.FS.readdir('.');
        for (const fname of pyodideFiles) {
          if (fname !== '.' && fname !== '..') {
            const stat = pyodide.FS.stat(fname);
            if (pyodide.FS.isFileSync(stat.mode)) pyodide.FS.unlink(fname);
          }
        }
      } catch(e) {}

      for (const [fname, content] of Object.entries(files)) {
        pyodide.FS.writeFile(fname, content);
      }

      await pyodide.runPythonAsync(files['main.py']);
      
      // Turn off watchdog after successful run
      await pyodide.runPythonAsync(`sys.settrace(None)`);
      
      const stdout = pyodide.runPython("sys.stdout.getvalue()");
      const stderr = pyodide.runPython("sys.stderr.getvalue()");
      let finalOutput = stdout;

      if (!stderr && activeVideo?.githubAssignment?.testCode) {
        try {
          await pyodide.runPythonAsync(activeVideo.githubAssignment.testCode);
          finalOutput += "\n\n✅ --------------------------\n✅ ALL TESTS PASSED! Great job.\n✅ --------------------------";
        } catch (testError: any) {
          const errorMsg = testError.message.split('AssertionError:')[1]?.strip() || "Test Failed: Output did not match expected results.";
          finalOutput += `\n\n❌ --------------------------\n❌ ${errorMsg}\n❌ --------------------------`;
        }
      }

      try {
        const currentPyodideFiles = pyodide.FS.readdir('.');
        const syncedFiles = { ...files };
        for (const fname of currentPyodideFiles) {
          if (fname !== '.' && fname !== '..') {
            const stat = pyodide.FS.stat(fname);
            if (pyodide.FS.isFileSync(stat.mode)) syncedFiles[fname] = pyodide.FS.readFile(fname, { encoding: 'utf8' });
          }
        }
        for (const fname in files) {
          if (!currentPyodideFiles.includes(fname)) delete syncedFiles[fname];
        }
        setFiles(syncedFiles);
      } catch(e) {}

      if (stderr) setOutput(`Error:\n${stderr}`);
      else setOutput(finalOutput || "Script executed successfully. (No output)");
      
    } catch (error: any) {
      try { await pyodide.runPythonAsync(`sys.settrace(None)`); } catch(e) {}
      let errorMessage = error.message;
      if (errorMessage.includes("TimeoutError")) {
        setOutput(`❌ Execution Error:\nInfinite Loop Detected! Your code ran for over 3 seconds.\nPlease check your 'while' loop and ensure it has a way to stop.`);
      } else {
        setOutput(`Syntax Error:\n${errorMessage.split('File "<exec>"')[1] || errorMessage}`);
      }
    } finally {
      setIsRunningCode(false);
    }
  };

  const runGitCommand = async () => {
  const cmd = gitCommandInput.trim();
  if (!cmd) return;

  // Handle clear separately — reset terminal
  if (cmd === "clear") {
    setGitCommandHistory([]);
    setOutput("");
    setGitCommandInput("");
    return;
  }

  const nextHistory = [...gitCommandHistory, "$ " + cmd];
  const nextState = { ...gitRepoState };
  nextState.files = nextState.files || {};
  nextState.branches = nextState.branches || ["main"];
  let response = "";

  if (cmd === "git init") {
    response = "Initialized empty Git repository in .git/";
  }
  else if (cmd === "git status") {
    const staged = nextState.staged || [];
    const modified = nextState.modified || [];
    let out = "On branch " + nextState.branch + "\n";
    if (!staged.length && !modified.length) {
      out += "nothing to commit, working tree clean";
    } else {
      if (staged.length) out += "Changes to be committed:\n  " + staged.map((f: string) => "new file: " + f).join("\n  ");
      if (modified.length) out += "\nChanges not staged for commit:\n  " + modified.map((f: string) => "modified: " + f).join("\n  ");
    }
    response = out;
  }
  else if (cmd.startsWith("git add ")) {
    const target = cmd.replace("git add ", "").trim();
    const toStage = target === "." ? [...(nextState.modified || []), ...(Object.keys(nextState.files || {}))] : [target];
    nextState.staged = Array.from(new Set([...(nextState.staged || []), ...toStage]));
    nextState.modified = (nextState.modified || []).filter((f: string) => !toStage.includes(f));
    response = toStage.length ? "staged: " + toStage.join(", ") : "nothing to stage";
  }
  else if (cmd.startsWith("git commit -m ")) {
    const msg = cmd.replace("git commit -m ", "").replace(/^["']|["']$/g, "");
    const staged = nextState.staged || [];
    if (!staged.length) {
      response = "nothing to commit, working tree clean";
    } else {
      const hash = Math.random().toString(36).substring(2, 9);
      nextState.commits = [...(nextState.commits || []), { hash, message: msg || "commit", files: staged, branch: nextState.branch, ts: Date.now() }];
      nextState.staged = [];
      response = "[" + nextState.branch + " " + hash + "] " + (msg || "commit") + "\n " + staged.length + " file" + (staged.length > 1 ? "s" : "") + " changed";
    }
  }
  else if (cmd === "git log" || cmd === "git log --oneline") {
    const commits = [...(nextState.commits || [])].reverse();
    if (!commits.length) { response = "no commits yet"; }
    else if (cmd === "git log --oneline") {
      response = commits.map((c: any) => (c.hash || "abc1234") + " " + c.message).join("\n");
    } else {
      response = commits.map((c: any) =>
        "commit " + (c.hash || "abc1234") + "\nDate: " + new Date(c.ts).toLocaleString() + "\n\n    " + c.message
      ).join("\n\n");
    }
  }
  else if (cmd === "git branch") {
    const branches = nextState.branches || ["main"];
    response = branches.map((b: string) => (b === nextState.branch ? "* " : "  ") + b).join("\n");
  }
  else if (cmd.startsWith("git checkout -b ")) {
    const newBranch = cmd.replace("git checkout -b ", "").trim();
    if (!newBranch) { response = "branch name required"; }
    else if ((nextState.branches || []).includes(newBranch)) { response = "fatal: A branch named '" + newBranch + "' already exists."; }
    else {
      nextState.branches = [...(nextState.branches || ["main"]), newBranch];
      nextState.branch = newBranch;
      response = "Switched to a new branch '" + newBranch + "'";
    }
  }
  else if (cmd.startsWith("git checkout ")) {
    const target = cmd.replace("git checkout ", "").trim();
    if (!(nextState.branches || ["main"]).includes(target)) { response = "error: pathspec '" + target + "' did not match any known branch"; }
    else {
      nextState.branch = target;
      response = "Switched to branch '" + target + "'";
    }
  }
  else if (cmd.startsWith("git merge ")) {
    const target = cmd.replace("git merge ", "").trim();
    if (!(nextState.branches || []).includes(target)) { response = "fatal: branch '" + target + "' not found"; }
    else if (target === nextState.branch) { response = "Already up to date."; }
    else { response = "Merge made by the 'ort' strategy.\n Fast-forward"; }
  }
  else if (cmd.startsWith("git diff")) {
    const staged = nextState.staged || [];
    const modified = nextState.modified || [];
    if (!staged.length && !modified.length) response = "(no changes to diff)";
    else response = "diff --git a/file b/file\n--- a/file\n+++ b/file\n@@ -1 +1 @@\n+your changes here";
  }
  else if (cmd.startsWith("git remote add ")) {
    const parts = cmd.replace("git remote add ", "").trim().split(" ");
    nextState.remotes = nextState.remotes || {};
    nextState.remotes[parts[0]] = parts[1] || "";
    response = "";
  }
  else if (cmd === "git remote -v") {
    const remotes = nextState.remotes || {};
    response = Object.keys(remotes).length
      ? Object.entries(remotes).map(([n, u]) => n + "\t" + u + " (fetch)\n" + n + "\t" + u + " (push)").join("\n")
      : "(no remotes configured)";
  }
  else if (cmd === "git push" || cmd.startsWith("git push ")) {
    const remotes = nextState.remotes || {};
    if (!Object.keys(remotes).length) response = "fatal: No remote repository configured.\nUse: git remote add origin <url>";
    else response = "Enumerating objects: " + (nextState.commits || []).length + ", done.\nTo " + Object.values(remotes)[0] + "\n * [new branch] " + nextState.branch + " -> " + nextState.branch;
  }
  else if (cmd.startsWith("git pull")) {
    response = "Already up to date.";
  }
  else if (cmd.startsWith("git stash")) {
    if (cmd === "git stash") {
      const staged = nextState.staged || [];
      nextState.stash = nextState.stash || [];
      if (!staged.length) response = "No local changes to save";
      else {
        nextState.stash.push(staged);
        nextState.staged = [];
        response = "Saved working directory and index state WIP on " + nextState.branch + ": stash@{0}";
      }
    } else if (cmd === "git stash pop") {
      if (!(nextState.stash || []).length) response = "No stash entries found.";
      else {
        const top = nextState.stash.pop();
        nextState.staged = [...(nextState.staged || []), ...top];
        response = "Restored stash@{0}";
      }
    }
  }
  else if (cmd.startsWith("touch ") || cmd.startsWith("echo ")) {
    const filename = cmd.startsWith("touch ") ? cmd.replace("touch ", "").trim() : cmd.split(">").pop()?.trim() || "file.txt";
    nextState.files = { ...(nextState.files || {}), [filename]: "" };
    nextState.modified = Array.from(new Set([...(nextState.modified || []), filename]));
    response = "";
  }
  else if (cmd.startsWith("ls")) {
    const fileList = Object.keys(nextState.files || {});
    response = fileList.length ? fileList.join("  ") : "(empty directory)";
  }
  else if (cmd.startsWith("mkdir ")) {
    response = "";
  }
  else if (cmd === "pwd") {
    response = "/home/student/my-project";
  }
  else {
    response = "command not found: " + cmd + "\n(Supported: git init, git status, git add, git commit -m, git log, git branch, git checkout, git merge, git diff, git remote, git push, git pull, git stash, touch, ls, clear)";
  }

  setGitRepoState(nextState);
  const newHistory = response ? [...nextHistory, response] : nextHistory;
  setGitCommandHistory(newHistory);
  setOutput(newHistory.join("\n"));
  setGitCommandInput("");
};
    const runActiveLab = async () => {
    if (isGitLab) {
      await runGitCommand();
      return;
    }
  await runPythonCode();
  };
  const askAITutor = async () => {
  if (isAskingAI) return;
  if (!isGitLab && !files['main.py'].trim()) return;
    setIsAskingAI(true);
    setAiResponse(null);
    try {
      const response = await fetch('/api/ai-tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
        labType: activeLabType,
        assignment: activeVideo.githubAssignment?.title || "Exercise",
        code: files["main.py"] || "",
        output: output || "No output yet.",
        gitContext: {
        commandInput: gitCommandInput,
        commandHistory: gitCommandHistory,
        repoState: gitRepoState
        }
        })      
      });
      const data = await response.json();
      if (data.success) setAiResponse(data.message);
      else setAiResponse("AI Tutor is taking a break. Please check your syntax manually.");
    } catch (error) {
      setAiResponse("Network error. AI Tutor could not be reached.");
    } finally {
      setIsAskingAI(false);
    }
  };

  const handleGenerateCertificate = async () => {
    try {
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      
      doc.setFillColor(18, 18, 18); doc.rect(0, 0, 297, 210, 'F');
      doc.setDrawColor(245, 158, 11); doc.setLineWidth(1.5); doc.rect(12, 12, 273, 186);
      doc.setDrawColor(251, 191, 36); doc.setLineWidth(0.5); doc.rect(15, 15, 267, 180);

      doc.setFont("helvetica", "bold"); doc.setFontSize(38); doc.setTextColor(255, 255, 255);
      doc.text("CERTIFICATE OF COMPLETION", 148.5, 45, { align: "center" });

      doc.setFont("helvetica", "italic"); doc.setFontSize(14); doc.setTextColor(168, 162, 158);
      doc.text("This prestigious credential is proudly presented to", 148.5, 70, { align: "center" });

      const studentName = String(user?.fullName || user?.firstName || "Dedicated Student");
      doc.setFont("helvetica", "bold"); doc.setFontSize(42); doc.setTextColor(245, 158, 11);
      doc.text(studentName.toUpperCase(), 148.5, 95, { align: "center" });

      doc.setFont("helvetica", "normal"); doc.setFontSize(14); doc.setTextColor(214, 211, 209);
      doc.text(`for successfully completing the curriculum and passing all technical requirements in:`, 148.5, 120, { align: "center" });
      
      doc.setFont("helvetica", "bold");
      // Certificates never show the batch number, e.g. "Python Live Session (Batch 1)" -> "Python Live Session"
      const certificateTitle = String(courseDetails?.title || "Python Foundation & Logic Building").replace(/\s*\(Batch\s*\d+\)/i, '').trim();
      doc.text(certificateTitle, 148.5, 135, { align: "center" });

      doc.setFont("helvetica", "italic"); doc.setFontSize(12); doc.setTextColor(168, 162, 158);
      doc.text("demonstrating the ability to read, understand, debug, and build Python programs independently.", 148.5, 150, { align: "center" });

      const today = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
      const uniqueId = `SA-${Math.random().toString(36).substring(2, 10).toUpperCase()}`;
      
      doc.setFont("courier", "bold"); doc.setFontSize(11); doc.setTextColor(251, 191, 36);
      doc.text(`ISSUED: ${today.toUpperCase()}`, 30, 175); doc.text(`VERIFICATION ID: ${uniqueId}`, 30, 182);

      doc.setFont("helvetica", "bold"); doc.setFontSize(18); doc.setTextColor(255, 255, 255);
      doc.text("Shivam Namdev", 250, 168, { align: "center" });
      doc.setDrawColor(168, 162, 158); doc.setLineWidth(0.5); doc.line(210, 172, 290, 172);
      doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(168, 162, 158);
      doc.text("Python Mentor & Software Professional", 250, 182, { align: "center" });

      doc.save(`${studentName.replace(/\s+/g, '_')}_Certificate.pdf`);
    } catch (error) {
      alert("Something went wrong while generating your certificate.");
    }
  };

  const getLanguage = (filename: string) => {
    if (filename.endsWith('.py')) return 'python';
    if (filename.endsWith('.csv')) return 'csv';
    if (filename.endsWith('.json')) return 'json';
    return 'plaintext';
  };

  if (!isLoaded || isVerifying) {
    return (
      <div className="h-screen w-screen flex flex-col bg-[#0d1117]">
        <div className="flex-grow flex items-center justify-center flex-col gap-4">
          <Loader2 className="animate-spin text-amber-500" size={48} />
          <p className="text-stone-400 font-medium">Verifying your course access...</p>
        </div>
      </div>
    );
  }

  if (!hasAccess) return <CourseDenied slug={params.slug} />;

  const handleEditorMount = (editor: any, monaco: any) => {
    if (!editor || !monaco) return;

    // Point the shared provider at this page's Pyodide on every mount (the provider outlives a page that is left and opened again).
    (monaco as any).__shivam_get_pyodide = () => pyodideRef.current;
    const editorKey = '__shivam_python_autocomplete_registered__';
    if ((monaco as any)[editorKey]) return;
    (monaco as any)[editorKey] = true;

    const model = editor.getModel();
    if (model) {
      model.updateOptions({ tabSize: 4, insertSpaces: true });
    }

    monaco.languages.registerCompletionItemProvider('python', {
      triggerCharacters: ['.'],
      provideCompletionItems: async (model: any, position: any) => {
        const pyodide = (monaco as any).__shivam_get_pyodide?.();
        if (!pyodide) return { suggestions: [] };

        const codeContent = model.getValue();
        const line = position.lineNumber;
        const column = position.column - 1;

        try {
          const completionsJson = pyodide.runPython(`get_completions("""${codeContent.replace(/"/g, '\\"')}""", ${line}, ${column})`);
          const completions = JSON.parse(completionsJson);

          const suggestions = completions.map((c: any) => {
            let kind = monaco.languages.CompletionItemKind.Variable;
            if (c.type === 'function') kind = monaco.languages.CompletionItemKind.Function;
            if (c.type === 'class') kind = monaco.languages.CompletionItemKind.Class;
            if (c.type === 'module') kind = monaco.languages.CompletionItemKind.Module;
            if (c.type === 'keyword') kind = monaco.languages.CompletionItemKind.Keyword;

            return {
              label: c.label,
              kind,
              insertText: c.label,
              detail: c.type,
              documentation: c.doc || `Python ${c.type}`,
              range: {
                startLineNumber: position.lineNumber,
                endLineNumber: position.lineNumber,
                startColumn: position.column,
                endColumn: position.column,
              },
            };
          });

          return { suggestions };
        } catch (error) {
          return { suggestions: [] };
        }
      },
    });

    editor.focus();
  };

  if (isLoading) {
    return (
      <div className="h-screen w-screen flex flex-col bg-[#0d1117]">
        <div className="flex-grow flex items-center justify-center flex-col gap-4">
          <Loader2 className="animate-spin text-amber-500" size={48} />
          <p className="text-stone-400 font-medium">Loading your personalized curriculum...</p>
        </div>
      </div>
    );
  }

  const totalVideos = playlist.flatMap(m => m.videos).length;
  const totalAssignments = playlist.flatMap(m => m.videos.filter((v: any) => v.githubAssignment)).length;
  const totalTasks = totalVideos + totalAssignments;
  const completedTasks = completedVideos.length + completedAssignments.length;
  const progressPercentage = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
  const courseHasExam = playlist.some((m: any) => m.videos.some((v: any) => isGradedExam(v.githubAssignment)));   // an exam is optional; when the course has one, passing it is part of the certificate
  
  const isVideoCompleted = activeVideo ? completedVideos.includes(activeVideo.id) : false;
  const isAssignmentCompleted = activeVideo ? completedAssignments.includes(activeVideo.id) : false;

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#0d1117] text-white font-sans">
      {preview && (
        <div role="status" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-amber-500 px-4 py-2 text-center text-sm font-bold text-black">
          <span>{PREVIEW_BANNER}</span>
          <Link href={`/admin/curriculum/${encodeURIComponent(params.slug)}`} className="underline">Back to the editor</Link>
        </div>
      )}
      <Banners placement="learning" />
      <header className="z-50 flex h-16 shrink-0 items-center justify-between border-b border-white/10 bg-[#161b22] px-3 md:px-4">
        <div className="flex items-center gap-3">
          <Link href={preview ? `/admin/curriculum/${encodeURIComponent(params.slug)}` : '/learning'} className="flex items-center gap-2 text-sm font-bold text-stone-400 transition-colors hover:text-amber-500">
            <ChevronLeft size={16} /> <span className="hidden sm:inline">Back</span>
          </Link>
          <div className="hidden h-6 w-px bg-white/10 md:block"></div>
          <h1 className="hidden max-w-[200px] truncate font-display text-lg font-black text-white sm:block md:max-w-md">
            {courseDetails?.title || "Python Live Session"}
          </h1>
        </div>

        <div className="flex items-center gap-2 md:gap-6">
          <div className="hidden md:flex items-center gap-3">
             <span className="text-xs font-bold text-stone-400">{completedTasks}/{totalTasks} Completed</span>
             <div className="h-2 w-32 overflow-hidden rounded-full border border-white/5 bg-[#0a0c10]">
               <div className="h-full rounded-full bg-green-500 transition-all duration-1000" style={{ width: `${progressPercentage}%` }}></div>
             </div>
          </div>
          {((progressPercentage >= 80 && (!courseHasExam || examStatus.is_passed)) || isAdmin) && (
            <button onClick={handleGenerateCertificate} className="flex items-center gap-1 rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 px-3 py-1.5 text-[10px] font-bold text-black shadow-lg transition-transform hover:scale-105 md:text-xs">
              <Award size={14} /> Certificate
            </button>
          )}
          <UserButton />
        </div>
      </header>

      <div className="flex flex-col md:flex-row md:flex-1">
        
        {/* LEFT SIDEBAR (PLAYLIST) */}
        <aside className="order-2 w-full shrink-0 border-r-0 border-b border-white/10 bg-[#0a0c10] md:order-1 md:w-80 md:border-r md:border-b-0 lg:w-96">
          <div className="p-5 border-b border-white/5 sticky top-0 bg-[#0a0c10] z-10">
            <h3 className="font-black text-white text-lg">Course Content</h3>
            <div className="md:hidden mt-3">
              <p className="text-stone-500 text-xs mb-1">{completedTasks}/{totalTasks} Tasks Completed</p>
              <div className="w-full bg-[#161b22] border border-white/5 rounded-full h-1.5 overflow-hidden">
                <div className="bg-green-500 h-full rounded-full transition-all" style={{ width: `${progressPercentage}%` }}></div>
              </div>
            </div>
          </div>

          <div className="flex-grow p-3">
            {playlist.map((module, mIdx) => (
              <div key={mIdx} className="mb-6">
                <h4 className="px-3 py-2 text-xs font-bold text-stone-500 uppercase tracking-widest">{module.moduleTitle}</h4>
                <div className="flex flex-col gap-1">
                  {module.videos.map((video: any) => {
                    const isActive = activeVideo?.id === video.id;
                    const isVidDone = completedVideos.includes(video.id);
                    const isAssDone = completedAssignments.includes(video.id);
                    const isLockedAdvanced = video.isAdvanced && !examStatus.is_passed && !isAdmin;
                    // 🚨 NEW: Shows File Icon if it's a standalone document!
                    const isDoc = video.type === 'document';
                    return (
                      <button 
                        key={video.id} 
                        onClick={() => {
                          if (isLockedAdvanced) {
                            showToast("🔒 Advanced Content Locked", "Pass the Final Exam with 80% to unlock this lesson.", "error");
                            return;
                          }
                          handleVideoChange(video);
                        }} 
                        className={`w-full text-left flex items-start gap-3 p-3 rounded-xl transition-all ${isLockedAdvanced ? 'opacity-50 cursor-not-allowed bg-stone-900/50' : isActive ? 'bg-[#161b22] border border-amber-500/30 shadow-sm' : 'hover:bg-white/5 border border-transparent'}`}
                      >
                        <div className="mt-0.5 flex-shrink-0">
                          {isLockedAdvanced ? <Lock size={16} className="text-stone-600" /> : isVidDone ? <CheckCircle size={16} className="text-green-500" /> :  isDoc ? <FileText size={16} className={isActive ? 'text-amber-500' : 'text-stone-500'} /> : <PlayCircle size={16} className={isActive ? 'text-amber-500' : 'text-stone-500'} />}
                        </div>
                        <div className="flex-grow pr-2">
                          <p className={`text-sm font-bold line-clamp-2 ${isActive ? 'text-amber-400' : 'text-stone-300'} ${(isVidDone || isLockedAdvanced) && !isActive ? 'opacity-50' : ''}`}>{video.title}</p>
                          {video.githubAssignment && !isLockedAdvanced && (
                            <p className={`text-xs mt-1 font-bold ${video.githubAssignment.isExam ? 'text-purple-400' : isAssDone ? 'text-green-500' : 'text-amber-500/70'}`}>
                              {video.githubAssignment.isExam ? "🏆 Final Exam" : isAssDone ? "✅ Assignment Submitted" : "📝 Pending Assignment"}
                            </p>
                          )}
                          {isLockedAdvanced && (
                            <p className="text-xs mt-1 font-bold text-red-400">🔒 Locked (Pass Exam Required)</p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* MAIN CONTENT AREA */}
        <main className="order-1 flex-1 overflow-y-auto bg-[#0d1117] md:order-2">
          
          {/* 🚨 NEW MODAL: Expected Outcome Viewer */}
          <AnimatePresence>
            {showOutcomeModal && (
              <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 md:p-8">
                <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="bg-[#0d1117] w-full max-w-4xl rounded-3xl border border-stone-700 shadow-2xl flex flex-col overflow-hidden max-h-[90vh]">
                  <div className="px-6 py-4 border-b border-stone-800 flex justify-between items-center bg-[#161b22]">
                    <h3 className="text-xl font-bold text-white flex items-center gap-2"><TerminalSquare className="text-amber-500" /> Expected Outcome</h3>
                    <button aria-label="Close code review" onClick={() => setShowOutcomeModal(false)} className="text-stone-400 hover:text-white transition-colors"><X size={24} /></button>
                  </div>
                  {/* 🚨 THE FIX: Rendering the specific step's outcome instead of the whole file! */}
                  <div className="flex-grow p-6 overflow-y-auto bg-[#0a0c10]">
                     <pre className="text-sm font-mono text-green-400 whitespace-pre-wrap leading-relaxed">
                       {expectedOutcomeSteps[currentStepIndex] || "No expected outcome provided for this step."}
                     </pre>
                  </div>
                  <div className="p-4 border-t border-stone-800 bg-[#161b22] flex justify-end">
                    <button onClick={() => setShowOutcomeModal(false)} className="px-8 py-3 bg-stone-700 hover:bg-stone-600 text-white rounded-xl font-bold transition-colors">Close</button>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>

          {examResult && <ExamResultModal result={examResult} onClose={() => setExamResult(null)} />}

          {/* Solution Modal */}
          <AnimatePresence>
            {showSolutionModal && (
              <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 md:p-8">
                <motion.div role="dialog" aria-modal="true" aria-label="Official Solution and Code Review" initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="bg-[#0d1117] w-full max-w-6xl rounded-3xl border border-stone-700 shadow-2xl flex flex-col overflow-hidden max-h-[90vh]">
                  <div className="px-6 py-4 border-b border-stone-800 flex justify-between items-center bg-[#161b22]">
                    <h3 className="text-xl font-bold text-white flex items-center gap-2"><Award className="text-amber-500" /> Official Solution & Code Review</h3>
                    <button ref={solutionCloseRef} aria-label="Close solution" onClick={() => setShowSolutionModal(false)} className="text-stone-400 hover:text-white transition-colors"><X size={24} /></button>
                  </div>
                  {(() => {
                    // SCP-126: every step of the lab, the learner's code beside the instructor's solution for that step
                    const review = buildReviewSteps({ stepCount: assignmentSteps.length, stepFiles, currentIndex: currentStepIndex, currentFiles: files, solutions: officialSolutionSteps, carryOver: !!activeVideo?.githubAssignment?.carryOverCode });
                    return (
                      <div className="flex-grow overflow-y-auto h-[60vh] p-4 space-y-6" data-testid="review-steps">
                        {review.sharedCode !== null && (
                          <div className="rounded-2xl border border-stone-800 overflow-hidden">
                            <div className="bg-[#161b22] px-4 py-3 border-b border-stone-800 text-stone-400 text-xs font-mono font-bold uppercase tracking-widest">Your Submitted Code (all steps)</div>
                            <pre className="p-5 text-sm font-mono text-stone-300 whitespace-pre-wrap leading-relaxed">{review.sharedCode}</pre>
                          </div>
                        )}
                        {review.steps.map(st => (
                          <section key={st.step} aria-label={`Review of step ${st.step}`} className="rounded-2xl border border-stone-800 overflow-hidden flex flex-col md:flex-row">
                            {st.code !== null && (
                              <div className="w-full md:w-1/2 md:border-r border-stone-800 flex flex-col">
                                <div className="bg-[#161b22] px-4 py-3 border-b border-stone-800 text-stone-400 text-xs font-mono font-bold uppercase tracking-widest">Your Submitted Code (Step {st.step})</div>
                                <pre className="flex-grow p-5 text-sm font-mono text-stone-300 whitespace-pre-wrap leading-relaxed">{st.hasCode ? st.code : "# No code was written for this step."}</pre>
                              </div>
                            )}
                            <div className={`w-full ${st.code !== null ? 'md:w-1/2' : ''} flex flex-col bg-[#0a0c10]`}>
                              <div className="bg-[#161b22] px-4 py-3 border-b border-stone-800 text-amber-500 text-xs font-mono font-bold uppercase tracking-widest flex items-center gap-2"><Code2 size={16}/> Instructor's Solution (Step {st.step})</div>
                              <pre className="flex-grow p-5 text-sm font-mono text-stone-200 whitespace-pre-wrap leading-relaxed">{st.solution ?? "# No official solution provided for this specific step."}</pre>
                            </div>
                          </section>
                        ))}
                      </div>
                    );
                  })()}
                  <div className="p-4 border-t border-stone-800 bg-[#161b22] flex justify-end">
                    <button onClick={() => setShowSolutionModal(false)} className="px-8 py-3 bg-stone-700 hover:bg-stone-600 text-white rounded-xl font-bold transition-colors">Close Code Review</button>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>

          <div className="max-w-[1200px] mx-auto w-full p-4 lg:p-8 flex flex-col gap-6 flex-grow">
            
            {/* 🚨 DYNAMIC MEDIA PLAYER (Shows Video OR Document Viewer) */}
            {activeVideo?.type === 'document' ? (
              <div className="w-full bg-[#121212] rounded-2xl overflow-hidden shadow-2xl aspect-video border border-white/10 relative flex flex-col">
                <div className="bg-[#161b22] px-4 py-3 border-b border-white/10 flex justify-between items-center z-10">
                  <span className="font-bold text-white flex items-center gap-2"><FileText size={18} className="text-amber-500"/> Document Viewer</span>
                  <a href={activeVideo.docUrl} download target="_blank" rel="noreferrer" className="text-xs bg-amber-500 text-black font-bold px-3 py-1.5 rounded-lg hover:bg-amber-400 transition-colors flex items-center gap-1">
                    Download <Download size={12}/>
                  </a>
                </div>
                <div className="flex-grow relative bg-white">
                  {/* 🚨 THE FIX: Smart URL parsing for external S3 links vs local files! */}
                  <iframe 
                    src={activeVideo.docUrl.endsWith('.pdf') ? activeVideo.docUrl : `https://docs.google.com/gview?url=${encodeURIComponent(window.location.origin + activeVideo.docUrl)}&embedded=true`} 
                    className="w-full h-full border-none"
                    title={activeVideo.title}
                  />
                </div>
              </div>
            ) : activeVideo ? (
              <div className="w-full overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl">
               <div className="relative aspect-video w-full"> 
               <iframe className="w-full h-full" src={`https://www.youtube.com/embed/${activeVideo.youtubeId}?rel=0&modestbranding=1`} title={activeVideo.title} frameBorder="0" allowFullScreen></iframe>
                <div className="absolute inset-0 pointer-events-none overflow-hidden z-50 flex items-center justify-center mix-blend-difference">
                  <motion.div animate={{ x:[-150, 150, 150, -150, -150], y:[-80, -80, 80, 80, -80] }} transition={{ duration: 25, repeat: Infinity, ease: "linear" }} className="absolute text-white/30 font-mono text-sm md:text-lg font-bold tracking-widest pointer-events-none drop-shadow-md transform -rotate-12">
                    {user?.primaryEmailAddress?.emailAddress || user?.id} <br/><span className="text-xs">DO NOT DISTRIBUTE</span>
                  </motion.div>
                </div>
               </div> 
              </div>
            ) : (
              <div className="w-full bg-[#0a0c10] rounded-2xl shadow-2xl aspect-video border border-white/10 flex flex-col items-center justify-center text-center p-8 shrink-0">
                <div className="w-20 h-20 bg-white/5 border border-white/10 rounded-full flex items-center justify-center mb-4">
                  <Clock size={40} className="text-amber-500" />
                </div>
                <h2 className="text-3xl font-black text-white mb-4">Live Classes Starting Soon</h2>
                {courseDetails?.hasLiveLink ? (
                  <Link href={`/live/${params.slug}`} className="px-8 py-4 rounded-full bg-amber-500 text-stone-900 font-bold text-lg flex items-center justify-center gap-2 hover:bg-amber-400 transition-colors shadow-lg mt-4">
                    <PlayCircle size={20} /> Enter Live Classroom
                  </Link>
                ) : (
                  <p className="text-stone-400 max-w-md">Once the live sessions begin, the recordings will be automatically uploaded and unlocked here.</p>
                )}
              </div>
            )}

            {/* Video Action Header */}
            {activeVideo && (
              <div className="p-6 md:p-8 rounded-2xl border border-white/10 bg-[#121212] shadow-xl relative overflow-hidden shrink-0">
                <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/5 blur-[50px] pointer-events-none" />
                
                <div className="relative z-10 flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                  <div className="flex-1">
                    <h2 className="mb-2 text-xl font-bold leading-snug text-white md:text-2xl">{activeVideo.title}</h2>
                    <p className="text-sm font-medium text-stone-400">Instructor: Shivam Namdev</p>
                  </div>
                  
                  <div className="flex flex-wrap items-center gap-3">
                    {/* Share Button omitted for document types to avoid thumbnail confusion */}
                    {isAdmin && activeVideo.type !== 'document' && (
                      <button onClick={async () => {
                        const shareUrl = `${siteOrigin}/share/${activeVideo.youtubeId}?t=${Date.now()}`;
                        const shareText = `🚀 Ready to Master Python?\n\nCheck out this exclusive lesson: *${activeVideo?.title}* from Shivam Academy!\n\n🎓 Click here to watch the video directly:\n${shareUrl}\n\n💻 Enroll here to unlock the full platform:\n${siteOrigin}/courses/${params.slug}`;
                        if (navigator.share) { try { await navigator.share({ title: activeVideo?.title || "Shivam Academy", text: shareText }); } catch (err) {} } 
                        else { navigator.clipboard.writeText(shareText); alert("Branded share message copied!"); }
                      }} className="px-4 py-3 rounded-xl bg-purple-500/10 text-purple-400 font-bold text-sm flex items-center justify-center gap-2 border border-purple-500/20 hover:bg-purple-500/20 transition-colors">
                        <Share2 size={18} /> Share
                      </button>
                    )}

                    {activeVideo.type !== 'document' && (
                      <button onClick={toggleLike} aria-pressed={hasLiked} className={`px-4 py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-colors border ${hasLiked ? 'bg-blue-500/20 text-blue-400 border-blue-500/30' : 'bg-[#1a1a1a] text-stone-400 border-stone-800 hover:bg-[#222]'}`}>
                        <ThumbsUp size={18} className={hasLiked ? "fill-blue-400" : ""} /> {likesCount} {likesCount === 1 ? 'Like' : 'Likes'}
                      </button>
                    )}

                    {isVideoCompleted ? (
                      <button disabled className="px-6 py-3.5 rounded-xl bg-green-500/10 text-green-400 font-bold text-sm flex items-center justify-center gap-2 border border-green-500/20 shadow-sm">
                        <CheckCircle size={18} /> {activeVideo.type === 'document' ? 'Read Complete' : 'Video Watched'}
                      </button>
                    ) : (
                      <button onClick={markAsComplete} disabled={isMarking} className="px-6 py-3.5 rounded-xl bg-amber-500 text-black font-black text-sm flex items-center justify-center gap-2 hover:bg-amber-400 transition-colors shadow-[0_0_20px_rgba(245,158,11,0.2)] disabled:opacity-70">
                      {isMarking ? <Loader2 size={18} className="animate-spin text-black"/> : <CheckCircle size={18} />} {activeVideo.type === 'document' ? 'Mark as Read' : 'Mark Complete'}                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* The Tabbed Content Area */}
            {activeVideo && (
               <div className="bg-[#0a0a0a] rounded-2xl border border-white/10 shadow-2xl overflow-hidden flex flex-col flex-grow min-h-[500px]">
                <div className="flex overflow-x-auto border-b border-white/10 bg-[#121212] shrink-0">
                  <button onClick={() => setActiveTab('description')} className={`flex-1 py-4 font-bold text-sm flex justify-center items-center gap-2 transition-all min-w-[150px] ${activeTab === 'description' ? 'text-amber-500 border-b-2 border-amber-500 bg-[#0a0a0a]' : 'text-stone-400 hover:text-stone-200'}`}><AlignLeft size={18} /> Details</button>
                  <button onClick={() => setActiveTab('qa')} className={`flex-1 py-4 font-bold text-sm flex justify-center items-center gap-2 transition-all min-w-[150px] ${activeTab === 'qa' ? 'text-amber-500 border-b-2 border-amber-500 bg-[#0a0a0a]' : 'text-stone-400 hover:text-stone-200'}`}><MessageCircle size={18} /> Q&A ({comments.length})</button>
                  {/* 🚨 NEW: MATERIALS TAB FOR ATTACHED DOCUMENTS */}
                  {activeVideo.attachedMaterials && (
                    <button onClick={() => setActiveTab('materials')} className={`flex-1 py-4 font-bold text-sm flex justify-center items-center gap-2 transition-all min-w-[150px] ${activeTab === 'materials' ? 'text-amber-500 border-b-2 border-amber-500 bg-[#0a0a0a]' : 'text-stone-400 hover:text-stone-200'}`}>
                      <BookOpen size={18} /> Materials
                    </button>
                  )}
                  {activeVideo.githubAssignment && (
                    <>
                      <button onClick={() => setActiveTab('practice')} className={`flex-1 py-4 font-bold text-sm flex justify-center items-center gap-2 transition-all min-w-[150px] ${activeTab === 'practice' ? 'text-amber-500 border-b-2 border-amber-500 bg-[#0a0a0a]' : 'text-stone-400 hover:text-stone-200'}`}><Code size={18} /> Practice {isAssignmentCompleted && "✅"}</button>
                       {/* Hide visualizer for exams */}
                       {!activeVideo.githubAssignment.isExam && (
                      <button onClick={() => setActiveTab('visualize')} className={`flex-1 py-4 font-bold text-sm flex justify-center items-center gap-2 transition-all min-w-[150px] ${activeTab === 'visualize' ? 'text-amber-500 border-b-2 border-amber-500 bg-[#0a0a0a]' : 'text-stone-400 hover:text-stone-200'}`}><Eye size={18} /> 
                      {isGitLab ? 'Git Graph' : 'Visualize'} </button>
                       )}
                    </>
                  )}
                </div>

                <div className="flex-grow flex flex-col relative overflow-y-auto">
                  
                  {activeTab === 'description' && (<div className="p-6 md:p-8 prose prose-invert max-w-none">
                    {activeVideo.practice && (
                      <a href={activeVideo.practice.href} target="_blank" rel="noopener noreferrer" data-testid="practice-lesson-link" className="not-prose mb-5 flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200 no-underline transition-colors hover:bg-emerald-500/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400">
                        <Code size={18} className="shrink-0 text-emerald-400" aria-hidden="true" />
                        <span className="flex-grow"><span className="block font-bold text-white">Practice this lesson</span><span className="block text-emerald-200/90">{activeVideo.practice.title}</span></span>
                        <span aria-hidden="true">→</span><span className="sr-only">(opens in a new tab)</span>
                      </a>
                    )}
                    <p className="text-stone-300 whitespace-pre-wrap leading-relaxed text-sm md:text-base">{activeVideo.description}</p></div>)}
                  {/* 🚨 THE NEW MATERIALS TAB PANEL */}
                  {activeTab === 'materials' && activeVideo.attachedMaterials && (
                    <div className="p-6 md:p-8 flex flex-col gap-4">
                      <h3 className="font-bold text-white mb-2">Lesson Materials</h3>
                      {activeVideo.attachedMaterials.map((mat: any, idx: number) => (
                        <a key={idx} href={mat.url} download target="_blank" rel="noreferrer" className="flex items-center gap-4 p-4 bg-[#121212] border border-white/10 rounded-2xl hover:bg-white/5 transition-colors group">
                           <div className="p-3 bg-amber-500/10 rounded-xl text-amber-500 group-hover:scale-110 transition-transform"><FileText size={20} /></div>
                           <div className="flex-grow">
                             <p className="font-bold text-stone-200 text-sm group-hover:text-amber-400 transition-colors">{mat.title}</p>
                             <p className="text-xs text-stone-500 mt-1 uppercase tracking-wider">{mat.type || 'Document'}</p>
                           </div>
                           <Download size={18} className="text-stone-500 group-hover:text-amber-500" />
                        </a>
                      ))}
                    </div>
                  )}
                  {activeTab === 'qa' && (
                    <div className="p-6 md:p-8 flex flex-col gap-6">
                      <form onSubmit={handlePostComment} className="flex flex-col gap-3">
                        <textarea value={newComment} onChange={(e) => setNewComment(e.target.value)} placeholder="Ask Shivam or the community..." className="w-full p-4 rounded-xl border border-white/10 bg-black text-white focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none transition-all" rows={3} required />
                        <div className="flex justify-end"><button type="submit" disabled={isPosting} className="px-6 py-2.5 rounded-xl bg-amber-500 text-black font-bold text-sm flex items-center gap-2 hover:bg-amber-400 transition-colors disabled:opacity-70 shadow-md">{isPosting ? <Loader2 size={16} className="animate-spin"/> : <Send size={16} />} Post Question</button></div>
                      </form>
                      <div className="space-y-6 pt-6 border-t border-white/10">
                        {comments.length === 0 ? <p className="text-center text-stone-500 text-sm italic py-4">No questions yet. Start the discussion!</p> : comments.map((comment) => (
                          <div key={comment.id} className="flex gap-4">
                            <img src={comment.user_image || "https://www.gravatar.com/avatar/?d=mp"} alt="User" className="w-10 h-10 rounded-full border border-white/10 shadow-sm" />
                            <div className="flex-grow bg-[#121212] p-4 rounded-2xl rounded-tl-none border border-white/5">
                              <div className="flex justify-between items-center mb-1"><h5 className="font-bold text-white text-sm">{comment.user_name}</h5></div>
                              <p className="text-stone-300 text-sm whitespace-pre-wrap">{comment.content}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeTab === 'practice' && activeVideo.githubAssignment && (
                    //<div className="flex flex-col lg:flex-row h-[700px] bg-[#0d1117] overflow-hidden border-t border-white/10 shadow-inner">
                    <div className="flex flex-col bg-[#0d1117] lg:flex-row lg:flex-grow">  
                      <div className="w-full border-b border-stone-800 bg-[#161b22] lg:w-1/3 lg:border-b-0 lg:border-r">
                        <div className="flex flex-col items-center p-4 border-b border-stone-800 bg-[#0d1117]">
                          <span className="text-[10px] font-bold text-stone-400 uppercase tracking-widest mb-3">Question {currentStepIndex + 1} of {assignmentSteps.length}</span>
                          <div className="flex gap-1.5 w-full justify-center">
                            {assignmentSteps.map((_, idx) => <div key={idx} className={`h-1.5 w-8 rounded-full ${idx < currentStepIndex ? 'bg-green-500' : idx === currentStepIndex ? 'bg-blue-500' : 'bg-stone-700'}`} />)}
                          </div>
                        </div>

                        <div className="flex-grow p-6 overflow-y-auto">
                          <h3 className="text-xl font-bold text-white mb-6">{activeVideo.githubAssignment.title}</h3>
                          <div className="prose prose-invert max-w-none text-sm text-stone-300 leading-relaxed mb-8 whitespace-pre-wrap font-sans">
                            {assignmentSteps[currentStepIndex] || "Loading instructions..."}
                          </div>
                          
                          {aiResponse && (
                            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="p-4 bg-purple-900/20 border border-purple-500/30 rounded-xl flex gap-3 items-start mt-6">
                              <div className="text-2xl">🤖</div>
                              <div>
                                <h4 className="font-bold text-purple-300 text-xs uppercase tracking-widest mb-1">AI Assistant</h4>
                                <p className="text-purple-200 text-xs leading-relaxed whitespace-pre-wrap">{aiResponse}</p>
                              </div>
                            </motion.div>
                          )}
                        </div>

                        <div className="p-4 border-t border-stone-800 bg-[#0d1117] flex justify-between items-center gap-2">
                          <button onClick={() => handleStepChange(Math.max(0, currentStepIndex - 1))} disabled={currentStepIndex === 0} className={`flex items-center gap-1 px-3 py-2 rounded-lg text-sm font-bold transition-colors ${currentStepIndex === 0 ? 'text-stone-600 cursor-not-allowed' : 'text-stone-300 hover:bg-stone-800 hover:text-white'}`}>
                            <ChevronLeft size={16} /> Prev
                          </button>

                          <div className="flex items-center gap-2">
                            {/* 🚨 NEW: Added Expected Outcome Button */}
                            {expectedOutcomeSteps.length > 0 && (
                              <button onClick={() => setShowOutcomeModal(true)} className="px-3 py-2 bg-stone-800 hover:bg-stone-700 text-stone-300 rounded-lg text-xs font-bold transition-colors border border-stone-700">
                                Expected Outcome
                              </button>
                            )}

                            {officialSolutionSteps.length > 0 && canViewSolution(assignmentSubmissions[activeVideo.id]) && (   /* SCP-54: only after the learner has submitted */
                              <button onClick={() => setShowSolutionModal(true)} className="px-3 py-2 bg-stone-800 hover:bg-stone-700 text-stone-300 rounded-lg text-xs font-bold transition-colors border border-stone-700">View Solution</button>
                            )}
                            
                            {currentStepIndex < assignmentSteps.length - 1 ? (
                              <button onClick={() => handleStepChange(currentStepIndex + 1)} className="flex items-center gap-1 px-4 py-2 bg-stone-800 rounded-lg text-sm font-bold text-amber-500 hover:bg-stone-700 hover:text-amber-400 transition-colors border border-stone-700 shadow-sm">
                                Next <ChevronRight size={16} />
                              </button>
                            ) : (
                              <button onClick={submitAssignment} disabled={isSubmittingAssignment} className={`px-4 py-2 rounded-lg text-xs font-bold flex justify-center items-center gap-2 transition-colors shadow-md ${activeVideo.githubAssignment?.isExam && !examStatus.is_passed ? 'bg-purple-600 hover:bg-purple-500 text-white' : isAssignmentCompleted ? 'bg-green-600 text-white' : 'bg-amber-500 hover:bg-amber-400 text-stone-900'}`}>
                                {isSubmittingAssignment ? <Loader2 size={14} className="animate-spin"/> : isGradedExam(activeVideo.githubAssignment) ? <Award size={14}/> : <CheckCircle2 size={14}/>} 
                                {isGradedExam(activeVideo.githubAssignment) ? `Submit Exam (${examStatus.attempts_used}/5)` : isAssignmentCompleted ? "Update" : "Submit"}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="min-h-[500px] flex-1 flex-col bg-[#0d1117] min-w-0 lg:flex">
                        <div className="flex bg-[#161b22] border-b border-stone-800 justify-between items-center pr-4 overflow-x-auto">
                          {isGitLab ? (
                            <div className="flex items-center gap-3 px-4 py-2.5">
                              <span className="text-xs font-mono text-stone-500">branch:</span>
                              <span className="text-xs font-mono font-bold text-amber-400">{gitRepoState.branch}</span>
                              {gitRepoState.staged.length > 0 && (
                                <span className="text-xs font-mono text-green-400">{gitRepoState.staged.length} staged</span>
                              )}
                              {gitRepoState.commits.length > 0 && (
                                <span className="text-xs font-mono text-blue-400">{gitRepoState.commits.length} commits</span>
                              )}
                              {/* SCP-55: start the simulator again (clears the terminal and the Git Graph; nothing is saved until Submit) */}
                              <button onClick={() => { resetGitLabState(); setOutput(""); }} aria-label="Reset the Git lab" className="ml-2 flex items-center gap-1 px-2.5 py-1 rounded-md bg-stone-800 hover:bg-stone-700 text-stone-300 text-xs font-bold border border-stone-700 transition-colors">
                                <RefreshCw size={12} /> Reset
                              </button>
                            </div>
                          ) : (
                            <div className="flex">
                              {Object.keys(files).map(filename => (
                                <div key={filename} onClick={() => setActiveFile(filename)} className={`px-4 py-2.5 text-xs font-mono flex items-center gap-2 cursor-pointer border-r border-stone-800 ${activeFile === filename ? 'bg-[#0d1117] text-amber-400 border-t-2 border-t-amber-500' : 'bg-[#161b22] text-stone-500 hover:text-stone-300 border-t-2 border-t-transparent'}`}>
                                  <FileText size={14} /> {filename}
                                  {filename !== 'main.py' && <X size={12} className="hover:text-red-400 ml-2" onClick={(e) => { e.stopPropagation(); handleDeleteFile(filename); }}/>}
                                </div>
                              ))}
                              <button onClick={handleAddFile} className="px-3 py-2 text-stone-500 hover:text-white transition-colors"><Plus size={16} /></button>
                            </div>
                          )}
                          <div className="flex gap-2 shrink-0 py-1.5 ml-4">
                            <button onClick={askAITutor} disabled={(!isGitLab && !files['main.py']?.trim()) || isAskingAI} className="px-3 py-1.5 bg-stone-800 hover:bg-stone-700 text-purple-400 rounded-md text-xs font-bold flex items-center justify-center gap-1 transition-colors border border-stone-700 disabled:opacity-50">
                              {isAskingAI ? <Loader2 size={12} className="animate-spin"/> : <MessageCircle size={12}/>} Ask AI
                            </button>
                            {!isGitLab && (
                            <button onClick={runActiveLab} disabled={isRunningCode || isPyodideLoading || isFetchingCode} className="px-3 py-1.5 bg-green-500 hover:bg-green-600 text-white rounded-md text-xs font-bold flex items-center justify-center gap-1 transition-colors disabled:opacity-50">
                              {isPyodideLoading || isFetchingCode ? <Loader2 size={12} className="animate-spin"/> : isRunningCode ? <Loader2 size={12} className="animate-spin"/> : <PlayCircle size={12}/>} Run
                            </button>
                          )}
                          </div>
                        </div>
                        {!isGitLab && (
                        <div className="flex-grow relative min-h-[300px] h-[300px] lg:h-auto"> {/* SCP-120: the editor is 100% of this box; a percentage of a min-height-only box is nothing on a phone (5 px tall). h-[300px] fixes it there, lg:h-auto keeps the desktop layout. */}
                          <Editor
                            height="100%"
                            defaultLanguage={getLanguage(activeFile)}
                            theme="vs-dark"
                            value={files[activeFile] || ""}
                            onChange={(value) => {
                              const updatedFiles = { ...files, [activeFile]: value || "" };
                              setFiles(updatedFiles);
                              syncCurrentStepFiles(updatedFiles);
                              setAiResponse(null);
                            }}
                            options={{
                              minimap: { enabled: false },
                              fontSize: 14,
                              padding: { top: 16 },
                              readOnly: false,
                              smoothScrolling: true,
                              automaticLayout: true,
                            }}
                            onMount={handleEditorMount}
                          />
                        </div>
                        )}
                        <div className={`${isGitLab ? 'flex-grow' : 'h-[200px]'} border-t border-stone-800 flex flex-col bg-[#0d1117] shrink-0`}>
                          <div className="flex items-center justify-between px-4 py-2 bg-[#161b22] border-b border-stone-800">
                            <div className="flex gap-4">
                              <span className="text-xs font-mono text-white border-b border-blue-500 pb-1">TERMINAL</span>
                            </div>
                            <button onClick={() => setOutput("")} className="text-stone-500 hover:text-stone-300 text-xs flex items-center gap-1"><RefreshCw size={12}/> Clear</button>
                          </div>
                          <div className="flex-grow p-4 overflow-y-auto bg-[#0d1117]">
                            <pre className={`text-sm font-mono whitespace-pre-wrap ${output.startsWith('Error') || output.startsWith('Syntax') || output.includes('❌') ? 'text-red-400' : 'text-green-400'}`}>{output || "shivam@academy:~$ _"}</pre>
                          </div>
                          {isGitLab && (
                            <form
                              onSubmit={(e) => { e.preventDefault(); runGitCommand(); }}
                              className="flex items-center gap-2 px-4 py-3 bg-[#0a0c10] border-t border-stone-800 shrink-0"
                            >
                              <span className="text-green-400 font-mono text-sm shrink-0">$</span>
                              <input
                                type="text"
                                value={gitCommandInput}
                                onChange={(e) => setGitCommandInput(e.target.value)}
                                placeholder="git status"
                                className="flex-1 bg-transparent text-green-400 font-mono text-sm focus:outline-none placeholder:text-stone-600"
                                autoComplete="off"
                                spellCheck={false}
                              />
                              <button type="submit" className="px-3 py-1 bg-green-500 hover:bg-green-600 text-white rounded-md text-xs font-bold transition-colors shrink-0">
                                Run
                              </button>
                            </form>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* VISUALIZER TAB */}
                  {activeTab === 'visualize' && activeVideo.githubAssignment && (
                    isGitLab ? <GitGraphVisualizer commits={gitRepoState.commits} branch={gitRepoState.branch} />: (
                      // existing Python Tutor iframe block stays here unchanged
                    <div className="p-6 md:p-8 flex flex-col flex-grow">
                      <div className="bg-[#121212] border border-white/10 p-4 rounded-xl flex justify-between items-center mb-6">
                        <div>
                          <h4 className="font-bold text-white mb-1">Code Visualizer</h4>
                          <p className="text-stone-400 text-sm">Note: The visualizer only steps through your <code className="bg-white/10 px-1 rounded">main.py</code> file.</p>
                        </div>
                      </div>
                      <div className="w-full bg-[#0d1117] rounded-xl border border-white/10 shadow-inner overflow-hidden flex-grow min-h-[500px] flex flex-col">
                        <div className="h-10 bg-[#0a0a0a] border-b border-white/10 flex items-center px-4 gap-2 shrink-0">
                          <div className="w-3 h-3 rounded-full bg-red-400"></div>
                          <div className="w-3 h-3 rounded-full bg-amber-400"></div>
                          <div className="w-3 h-3 rounded-full bg-green-400"></div>
                          <span className="text-xs font-mono font-bold text-stone-500 ml-4">shivam-academy-visualizer.exe</span>
                        </div>
                        <div className="flex-grow relative overflow-hidden">
                          <iframe className="absolute top-0 left-0 w-full h-full invert hue-rotate-180 contrast-125 brightness-110" style={{ backgroundColor: "transparent" }} frameBorder="0" src={`https://pythontutor.com/iframe-embed.html#code=${encodeURIComponent(files['main.py'] || "")}&cumulative=false&heapPrimitives=nevernest&mode=display&origin=opt-frontend.js&py=3&rawInputLstJSON=%5B%5D&textReferences=false`}></iframe>
                        </div>
                      </div>
                    </div>
                  ))}

                </div>
              </div>
            )}
          </div>
         </main>
       </div>        
      {/* GLOBAL TOAST NOTIFICATION */}
      <AnimatePresence>
        {toastConfig.show && (
          <motion.div 
            initial={{ opacity: 0, y: 50, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.2 } }}
            className={`fixed bottom-10 right-10 px-6 py-4 rounded-2xl shadow-2xl flex items-center gap-4 z-[9999] border text-white ${toastConfig.type === 'error' ? 'bg-red-600 border-red-400' : 'bg-green-600 border-green-400'}`}
          >
            <div className="bg-black/20 p-2 rounded-full">
              {toastConfig.type === 'error' ? <X size={24} className="text-white" /> : <Award size={24} className="text-white" />}
            </div>
            <div>
              <h4 className="font-black text-sm uppercase tracking-widest">{toastConfig.title}</h4>
              <p className="text-xs font-bold opacity-90">{toastConfig.desc}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}