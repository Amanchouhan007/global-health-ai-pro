import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import MinimalSidebar from './dashboard/MinimalSidebar';
import WorkspaceTopBar from './dashboard/WorkspaceTopBar';
import HealthCardShowcase from './HealthCardShowcase';
import MinimalLibraryView from './dashboard/MinimalLibraryView';
import HelpModal from './dashboard/HelpModal';
import ProfileSettingsModal from './dashboard/ProfileSettingsModal';
import FloatingHealthChatbot from './dashboard/FloatingHealthChatbot';
import { getClientCategories } from './ExploreCategories';
import { userPortalStorage } from '../services/userPortalStorage';
import {
  Mic,
  ArrowUp,
  ArrowRight,
  Sparkles,
  Lock,
  Search,
  Check,
  Shield,
  BookOpen,
  Target,
  UserCheck,
  Stethoscope
} from 'lucide-react';

export default function UserDashboard({ onNavigate, initialSymptom = '', initialCategory = null }) {
  const { user, logout } = useAuth();
  const { isDark } = useTheme();
  const { t } = useLanguage();

  const dashboardCategories = getClientCategories(t).map((cat) => ({
    ...cat,
    name: cat.title,
    description: cat.desc,
    dotColor: cat.isMain ? 'bg-[#D81B60]' : 'bg-[#2E8B57]'
  }));

  const getCategoryName = (cat) => {
    if (!cat) return '';
    return cat.title || t('categoryNames', cat.id, cat.name);
  };

  // Auth gate: require an authenticated user or admin session (no guest bypass)
  const isAuth = Boolean(user && (user.role === 'user' || user.role === 'admin'));
  const effectiveUser = isAuth ? user : null;

  // Category state (Default: null for General Guidance; set only when user clicks a category)
  const [activeCategory, setActiveCategory] = useState(initialCategory || null);
  const [chatSessionId, setChatSessionId] = useState(0);

  // View state: 'workspace' | 'library'
  const [activeView, setActiveView] = useState('workspace');

  // User input prompt state
  const [promptText, setPromptText] = useState(initialSymptom || '');
  const [externalPrompt, setExternalPrompt] = useState(
    initialSymptom ? { text: initialSymptom, nonce: 'init' } : null
  );
  const [isListening, setIsListening] = useState(false);

  // Active severity toggle for AI guidance demo: 'GREEN' | 'YELLOW' | 'RED'
  const [activeSeverity, setActiveSeverity] = useState(() => {
    if (initialSymptom && initialSymptom.trim()) {
      const lower = initialSymptom.toLowerCase();
      if (lower.includes('chest pain') || lower.includes('breathing') || lower.includes('blood') || lower.includes('severe') || lower.includes('unconscious')) {
        return 'RED';
      } else if (lower.includes('fever') || lower.includes('cough') || lower.includes('days') || lower.includes('headache') || lower.includes('sugar') || lower.includes('pain')) {
        return 'YELLOW';
      }
    }
    return 'GREEN';
  });

  // Modal states
  const [helpOpen, setHelpOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Saved reports & conversations from storage
  const [reports, setReports] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [restoredMessages, setRestoredMessages] = useState(null);
  const [portalError, setPortalError] = useState('');

  useEffect(() => {
    if (initialCategory) {
      setActiveCategory(initialCategory);
    }
  }, [initialCategory]);

  useEffect(() => {
    if (initialSymptom && initialSymptom.trim()) {
      setPromptText(initialSymptom);
      const lower = initialSymptom.toLowerCase();
      if (lower.includes('chest pain') || lower.includes('breathing') || lower.includes('blood') || lower.includes('severe') || lower.includes('unconscious')) {
        setActiveSeverity('RED');
      } else if (lower.includes('fever') || lower.includes('cough') || lower.includes('days') || lower.includes('headache') || lower.includes('sugar') || lower.includes('pain')) {
        setActiveSeverity('YELLOW');
      } else {
        setActiveSeverity('GREEN');
      }
    }
  }, [initialSymptom]);

  useEffect(() => {
    if (effectiveUser?.email) {
      setReports(userPortalStorage.getReports(effectiveUser.email));
      setConversations(userPortalStorage.getConversations(effectiveUser.email));
      userPortalStorage.fetchFromBackend(effectiveUser.email).then(({ conversations: remoteConvs, reports: remoteReps }) => {
        if (remoteConvs) setConversations(remoteConvs);
        if (remoteReps) setReports(remoteReps);
      });
    }
  }, [effectiveUser?.email]);

  const handleLogout = () => {
    logout();
    if (onNavigate) {
      onNavigate('/login');
    } else {
      window.location.pathname = '/login';
    }
  };

  const handleNavigateHome = () => {
    if (onNavigate) {
      onNavigate('/');
    } else {
      window.location.pathname = '/';
    }
  };

  // Select a category from the 12 categories list
  const handleSelectCategory = (cat) => {
    setActiveCategory(cat);
    setActiveView('workspace');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // "+ New Assessment Chat" CTA handler - resets category and starts a fresh chat session
  const handleNewChat = () => {
    setActiveCategory(null);
    setActiveView('workspace');
    setPromptText('');
    setExternalPrompt(null);
    setActiveConversationId(null);
    setRestoredMessages(null);
    setPortalError('');
    setActiveSeverity('GREEN');
    setChatSessionId((prev) => prev + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => {
      const chatInput = document.querySelector('#dashboard-clinical-chat textarea, #dashboard-clinical-chat input[type="text"]');
      if (chatInput) {
        chatInput.focus();
      }
    }, 60);
  };

  // Analyze Symptoms Submit
  const handleAnalyzeSymptoms = (e) => {
    if (e) e.preventDefault();
    if (!promptText.trim()) return;

    const lower = promptText.toLowerCase();
    // Intelligent guidance detection
    if (lower.includes('chest pain') || lower.includes('breathing') || lower.includes('blood') || lower.includes('severe') || lower.includes('unconscious')) {
      setActiveSeverity('RED');
    } else if (lower.includes('fever') || lower.includes('cough') || lower.includes('days') || lower.includes('headache') || lower.includes('sugar') || lower.includes('pain')) {
      setActiveSeverity('YELLOW');
    } else {
      setActiveSeverity('GREEN');
    }

    // Record past consultation
    const newConv = {
      id: `conv-${Date.now()}`,
      title: promptText.length > 40 ? `${promptText.substring(0, 40)}...` : promptText,
      categoryName: activeCategory ? activeCategory.name : 'General Guidance',
      date: new Date().toISOString(),
      preview: activeCategory
        ? `Assessed in ${activeCategory.name} mode. Clinical severity categorized under ${activeSeverity}.`
        : `General symptom assessment. Clinical severity categorized under ${activeSeverity}.`,
      messages: []
    };
    const updated = userPortalStorage.saveConversation(effectiveUser?.email, newConv);
    setConversations(updated);
  };

  // Example Prompt Chips click
  const handleSelectPromptChip = (chipText) => {
    setPromptText(chipText);
    const lower = chipText.toLowerCase();
    if (lower.includes('chest pain') || lower.includes('breathing')) {
      setActiveSeverity('RED');
    } else if (lower.includes('fever') || lower.includes('cough') || lower.includes('sugar') || lower.includes('triglycerides')) {
      setActiveSeverity('YELLOW');
    } else {
      setActiveSeverity('GREEN');
    }
  };

  // Voice dictation
  const handleVoiceInput = () => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      alert('Voice dictation is supported in modern Chrome and Edge browsers.');
      return;
    }
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = false;

    setIsListening(true);
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setPromptText(prev => prev ? `${prev} ${transcript}` : transcript);
      setIsListening(false);
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);
    recognition.start();
  };

  // Save report to library
  const handleSaveReport = (report) => {
    setPortalError('');
    const updated = userPortalStorage.saveReport(
      effectiveUser?.email,
      report,
      (err) => setPortalError(err)
    );
    setReports(updated);
  };

  const handleDeleteReport = (reportId) => {
    if (!window.confirm('Delete this saved report?')) return;
    setPortalError('');
    const updated = userPortalStorage.deleteReport(effectiveUser?.email, reportId, (err) => setPortalError(err));
    setReports(updated);
  };

  const handleDeleteConversation = (convId) => {
    if (!window.confirm('Delete this saved conversation?')) return;
    setPortalError('');
    const updated = userPortalStorage.deleteConversation(effectiveUser?.email, convId, (err) => setPortalError(err));
    setConversations(updated);
    if (activeConversationId === convId) {
      setActiveConversationId(null);
      setRestoredMessages(null);
    }
  };

  const handleRenameConversation = (convId, newTitle) => {
    const clean = String(newTitle || '').trim();
    if (!clean) return;
    setPortalError('');
    const updated = userPortalStorage.renameConversation(effectiveUser?.email, convId, clean, (err) => setPortalError(err));
    setConversations(updated);
  };

  // Open past conversation and restore full message history
  const handleOpenConversation = (convId) => {
    const found = conversations.find(c => c.id === convId);
    if (found) {
      setActiveConversationId(found.id);
      setRestoredMessages(Array.isArray(found.messages) && found.messages.length > 0 ? found.messages : null);
      setPromptText(found.title || '');
      setChatSessionId((prev) => prev + 1);
      setActiveView('workspace');
    }
  };

  // Example prompt chips to show below input
  const exampleChips = [
    activeCategory?.examplePrompt || t('chat', 'quickPrompt3', 'Mild dry cough and low-grade fever for 2 days'),
    t('chat', 'quickPrompt1', 'Severe right-side headache with sensitivity to bright lights'),
    t('chat', 'quickPrompt2', 'Chest tightness on exertion radiating to left shoulder'),
    t('chat', 'quickPrompt5', 'What is a normal blood pressure reading?')
  ];

  // Route protection
  if (!isAuth) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl p-8 shadow-sm border border-slate-200 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-teal-50 text-[#0D9488] flex items-center justify-center mx-auto border border-teal-100">
            <Lock className="w-5 h-5 stroke-[2.2]" />
          </div>
          <h2 className="text-xl font-bold text-slate-900">Sign In Required</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            Please sign in to access your personal GlobalHealthAI workspace.
          </p>
          <div className="pt-2">
            <button
              onClick={() => onNavigate ? onNavigate('/login') : (window.location.pathname = '/login')}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs shadow-xs transition-colors cursor-pointer"
            >
              Sign In to Continue
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="h-screen w-full max-w-full overflow-hidden font-sans flex antialiased bg-[#F8FAF9] text-slate-900 transition-colors duration-300"
    >

      {/* 1. Left Sidebar (260px fixed, clean & structured) */}
      <MinimalSidebar
        activeCategory={activeCategory}
        onSelectCategory={handleSelectCategory}
        onNewChat={handleNewChat}
        onOpenLibrary={() => setActiveView('library')}
        activeView={activeView}
        onOpenHelp={() => setHelpOpen(true)}
        onOpenProfile={() => setProfileOpen(true)}
        user={effectiveUser}
        mobileOpen={mobileSidebarOpen}
        setMobileOpen={setMobileSidebarOpen}
        onNavigateHome={handleNavigateHome}
      />

      {/* 2. Main Workspace Layout */}
      <div className="flex-1 flex flex-col h-full min-w-0 w-full max-w-full overflow-hidden lg:pl-[260px]">

        {/* Minimalist Top Bar with Ink-Bleed Theme Toggle */}
        <WorkspaceTopBar
          activeCategory={activeCategory}
          onSelectCategory={handleSelectCategory}
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
          activeView={activeView}
        />

        {/* Dynamic Main View */}
        <main className="flex-1 w-full max-w-full p-2.5 xs:p-3 sm:p-6 lg:p-8 pb-24 sm:pb-24 overflow-y-auto overflow-x-hidden">

          {activeView === 'library' ? (
            /* LIBRARY VIEW */
            <MinimalLibraryView
              reports={reports}
              conversations={conversations}
              onOpenConversation={handleOpenConversation}
              onDeleteReport={handleDeleteReport}
              onDeleteConversation={handleDeleteConversation}
              onRenameConversation={handleRenameConversation}
            />
          ) : (
            /* MAIN CENTERED HEALTH WORKSPACE - GlobalHealthAI Theme */
            <div className="max-w-7xl w-full mx-auto space-y-4 sm:space-y-6 py-1 xs:py-2 sm:py-4 overflow-hidden">

              {/* Landing Page Clinical Trust Ribbon */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 xs:gap-2.5 p-1.5 xs:p-2 rounded-2xl bg-white/80 dark:bg-[#0B132B]/80 backdrop-blur-xs border border-emerald-200/70 dark:border-slate-800 shadow-2xs w-full max-w-full overflow-hidden">
                <div className="flex items-center gap-1.5 xs:gap-2 px-2 xs:px-3 py-1.5 rounded-xl bg-[#F4F9F6] dark:bg-slate-800/60 border border-emerald-200/70 dark:border-slate-700/60 text-left min-w-0 overflow-hidden">
                  <div className="w-6 h-6 rounded-lg bg-orange-100 dark:bg-orange-950/60 text-[#F04B0A] flex items-center justify-center shrink-0">
                    <Shield className="w-3.5 h-3.5" />
                  </div>
                  <div className="leading-tight min-w-0 flex-1 overflow-hidden">
                    <span className="block text-[10.5px] xs:text-[11px] font-bold text-slate-900 dark:text-white truncate">{t('dashboard', 'ribbonSafety', 'Safety First')}</span>
                    <span className="text-[9.5px] xs:text-[10px] text-slate-500 dark:text-slate-400 truncate block">{t('dashboard', 'ribbonSafetySub', 'Red-Flag Guidance')}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 xs:gap-2 px-2 xs:px-3 py-1.5 rounded-xl bg-[#F4F9F6] dark:bg-slate-800/60 border border-emerald-200/70 dark:border-slate-700/60 text-left min-w-0 overflow-hidden">
                  <div className="w-6 h-6 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-[#2E8B57] flex items-center justify-center shrink-0">
                    <BookOpen className="w-3.5 h-3.5" />
                  </div>
                  <div className="leading-tight min-w-0 flex-1 overflow-hidden">
                    <span className="block text-[10.5px] xs:text-[11px] font-bold text-slate-900 dark:text-white truncate">{t('dashboard', 'ribbonCards', '1,000 Cards')}</span>
                    <span className="text-[9.5px] xs:text-[10px] text-slate-500 dark:text-slate-400 truncate block">{t('dashboard', 'ribbonCardsSub', 'Clinically Reviewed')}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 xs:gap-2 px-2 xs:px-3 py-1.5 rounded-xl bg-[#F4F9F6] dark:bg-slate-800/60 border border-emerald-200/70 dark:border-slate-700/60 text-left min-w-0 overflow-hidden">
                  <div className="w-6 h-6 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <Target className="w-3.5 h-3.5" />
                  </div>
                  <div className="leading-tight min-w-0 flex-1 overflow-hidden">
                    <span className="block text-[10.5px] xs:text-[11px] font-bold text-slate-900 dark:text-white truncate">{t('dashboard', 'ribbonAnswers', 'Specific Answers')}</span>
                    <span className="text-[9.5px] xs:text-[10px] text-slate-500 dark:text-slate-400 truncate block">{t('dashboard', 'ribbonAnswersSub', '≈ 100 Words Guidance')}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 xs:gap-2 px-2 xs:px-3 py-1.5 rounded-xl bg-[#F4F9F6] dark:bg-slate-800/60 border border-emerald-200/70 dark:border-slate-700/60 text-left min-w-0 overflow-hidden">
                  <div className="w-6 h-6 rounded-lg bg-teal-100 dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-400 flex items-center justify-center shrink-0">
                    <UserCheck className="w-3.5 h-3.5" />
                  </div>
                  <div className="leading-tight min-w-0 flex-1 overflow-hidden">
                    <span className="block text-[10.5px] xs:text-[11px] font-bold text-slate-900 dark:text-white truncate">{t('dashboard', 'ribbonDoctor', 'Dr P. Madhukar')}</span>
                    <span className="text-[9.5px] xs:text-[10px] text-slate-500 dark:text-slate-400 truncate block">{t('dashboard', 'ribbonDoctorSub', '38 Yrs Clinical Practice')}</span>
                  </div>
                </div>
              </div>

              {/* Clean Branding Greeting */}
              <div className="text-center space-y-2 pt-1 px-1">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EBF5F0] border border-emerald-200 text-[#2E8B57] text-xs font-semibold shadow-2xs">
                  <Sparkles className="w-3.5 h-3.5 text-[#2E8B57]" />
                  <span>{t('dashboard', 'ribbonBadge', 'Physician-Curated Symptom Education')}</span>
                </div>

                <h1 className="text-xl xs:text-2xl sm:text-3xl lg:text-[34px] font-extrabold text-slate-900 tracking-tight leading-snug break-words">
                  {t('dashboard', 'headline', 'Know Your Symptoms. Understand the Possibilities.')}
                </h1>

                <p className="text-xs sm:text-sm text-slate-600 max-w-xl mx-auto leading-relaxed">
                  {activeCategory ? (
                    <>
                      {t('dashboard', 'focused', 'Focused:')} <strong className="text-[#2E8B57] font-bold">{getCategoryName(activeCategory)}</strong>. {t('dashboard', 'subheadline', 'Describe your symptoms, ask about lab reports, or check clinical red flags for safe and reliable guidance.')}
                    </>
                  ) : (
                    t('dashboard', 'subheadline', 'Describe your symptoms, ask about lab reports, or check clinical red flags for safe and reliable guidance.')
                  )}
                </p>
              </div>

              {/* Hero-Themed Interactive Clinical Chatboard */}
              {portalError && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium flex items-center justify-between">
                  <span>{portalError}</span>
                  <button type="button" onClick={() => setPortalError('')} className="text-amber-700 font-bold ml-2 cursor-pointer">×</button>
                </div>
              )}
              <div id="dashboard-clinical-chat" className="w-full">
                <FloatingHealthChatbot
                  key={`dashboard-chat-${activeCategory?.id || 'symptoms'}-${chatSessionId}`}
                  inline={true}
                  compact={true}
                  user={effectiveUser}
                  initialMessages={restoredMessages}
                  activeCategory={
                    activeCategory || {
                      id: 'symptoms',
                      title: 'My Symptoms',
                      name: 'My Symptoms',
                      desc: 'Immediate emergency guidance, red-flag detection, and 1,000+ acute clinical symptom checklists.',
                      isMain: true
                    }
                  }
                  externalPrompt={externalPrompt}
                  onSaveReport={handleSaveReport}
                  onMessagesChange={(msgs) => {
                    const userMsgs = msgs.filter((m) => m.sender === 'user');
                    if (userMsgs.length === 0) return;
                    const firstUserText = userMsgs[0].text || 'Health Consultation';
                    const lastMsg = msgs[msgs.length - 1];
                    const convId = activeConversationId || `conv-${Date.now()}`;
                    if (!activeConversationId) setActiveConversationId(convId);
                    const convPayload = {
                      id: convId,
                      title: firstUserText.length > 40 ? `${firstUserText.substring(0, 40)}...` : firstUserText,
                      categoryName: activeCategory ? activeCategory.name : 'General Guidance',
                      date: new Date().toISOString(),
                      preview: (lastMsg?.text || '').slice(0, 120),
                      messages: msgs,
                    };
                    const updated = userPortalStorage.saveConversation(
                      effectiveUser?.email,
                      convPayload,
                      (err) => setPortalError(err)
                    );
                    setConversations(updated);
                  }}
                  onMessageSent={(msgText) => {
                    setPromptText(msgText);
                    const lower = msgText.toLowerCase();
                    let nextSev = 'GREEN';
                    if (lower.includes('chest pain') || lower.includes('breathing') || lower.includes('blood') || lower.includes('severe') || lower.includes('unconscious')) {
                      nextSev = 'RED';
                    } else if (lower.includes('fever') || lower.includes('cough') || lower.includes('days') || lower.includes('headache') || lower.includes('sugar') || lower.includes('pain')) {
                      nextSev = 'YELLOW';
                    }
                    setActiveSeverity(nextSev);
                  }}
                />
              </div>

              {/* Interactive "Quick Focus Topics" Shelf (Eliminates empty feeling) */}
              <div className="pt-1">
                <div className="flex items-center justify-between px-1 mb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                      {t('dashboard', 'healthFocus', 'Explore by Health Focus')}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {activeCategory ? `(${t('dashboard', 'focused', 'Focused:')} ${getCategoryName(activeCategory)})` : `(${t('dashboard', 'allCategories', 'All Categories')})`}
                    </span>
                  </div>
                  {activeCategory && (
                    <button
                      type="button"
                      onClick={() => setActiveCategory(null)}
                      className="text-xs text-[#2E8B57] dark:text-emerald-400 hover:text-[#247147] dark:hover:text-white font-bold transition-colors cursor-pointer hover:underline"
                    >
                      ✕ {t('dashboard', 'allCategories', 'Clear Focus (General)')}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                  {dashboardCategories.map((cat) => {
                    const isCurrent = activeCategory?.id === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setActiveCategory(cat)}
                        className={`p-2.5 xs:p-3 rounded-xl border text-left transition-all cursor-pointer group flex flex-col justify-between min-w-0 overflow-hidden ${isCurrent
                          ? 'bg-white dark:bg-[#0F1C36] border-[#2E8B57] ring-2 ring-emerald-500/20 shadow-sm'
                          : 'bg-white dark:bg-[#0B132B]/80 hover:bg-[#F4F9F6] dark:hover:bg-[#0F1C36] border-emerald-200/70 dark:border-slate-800 hover:border-[#2E8B57]/50 dark:hover:border-slate-700 shadow-2xs hover:shadow-xs'
                          }`}
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <span className={`w-2.5 h-2.5 rounded-full ${cat.dotColor} shrink-0`} />
                          {isCurrent && <Check className="w-3.5 h-3.5 text-[#2E8B57] stroke-[2.5]" />}
                        </div>
                        <span className="text-xs font-bold text-slate-900 dark:text-white leading-tight group-hover:text-[#2E8B57] dark:group-hover:text-emerald-400 transition-colors truncate">
                          {getCategoryName(cat)}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                          {cat.description}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

            </div>
          )}

        </main>

      </div>

      {/* Modals */}
      {helpOpen && <HelpModal onClose={() => setHelpOpen(false)} />}

      {profileOpen && (
        <ProfileSettingsModal
          user={effectiveUser}
          onClose={() => setProfileOpen(false)}
          onLogout={handleLogout}
        />
      )}

    </div>
  );
}
