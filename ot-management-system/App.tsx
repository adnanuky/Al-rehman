

import React, { useState, createContext, useContext, useMemo, useCallback, useEffect, ReactNode, useRef } from 'react';
import type { 
  OTSettings, Patient, Doctor, Room, Operation, User, Staff, Attendance, Salary, AppContextType, Page, PaymentStatus, AttendanceStatus 
} from './types';
import useLocalStorage from './hooks/useLocalStorage';

// --- CUSTOM HOOK FOR SESSION STORAGE ---
function useSessionStorage<T,>(key: string, initialValue: T): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [storedValue, setStoredValue] = useState<T>(() => {
    try {
      const item = window.sessionStorage.getItem(key);
      return item ? JSON.parse(item) : initialValue;
    } catch (error) {
      console.error(error);
      return initialValue;
    }
  });

  const setValue: React.Dispatch<React.SetStateAction<T>> = (value) => {
    try {
      const valueToStore = value instanceof Function ? value(storedValue) : value;
      setStoredValue(valueToStore);
      window.sessionStorage.setItem(key, JSON.stringify(valueToStore));
    } catch (error) {
      console.error(error);
    }
  };

  return [storedValue, setValue];
}


// --- CONSTANTS ---
const SIDEBAR_LINKS: { key: Page; text: string; icon: string }[] = [
    { key: 'dashboard', text: 'Dashboard', icon: 'bi-speedometer2' },
    { key: 'patients', text: 'Patient Management', icon: 'bi-people' },
    { key: 'doctors', text: 'Doctor Management', icon: 'bi-person-badge' },
    { key: 'rooms', text: 'Room Management', icon: 'bi-building' },
    { key: 'operations', text: 'OT Management', icon: 'bi-calendar2-heart' },
    { key: 'staff', text: 'Staff Management', icon: 'bi-person-workspace' },
    { key: 'billing', text: 'Accounts & Billing', icon: 'bi-currency-dollar' },
    { key: 'reports', text: 'Reports', icon: 'bi-file-earmark-bar-graph' },
    { key: 'settings', text: 'Settings', icon: 'bi-gear' },
    { key: 'users', text: 'Users', icon: 'bi-person-circle' },
];

const OPERATION_TYPES: string[] = [
    "C-Section / Cesarean Section", "Normal Vaginal Delivery with Episiotomy", "Hysterectomy", "Myomectomy",
    "Ovarian Cyst Surgery", "Appendectomy", "Hernia Repair", "Gallbladder Removal (Cholecystectomy)",
    "Fracture Fixation", "Tonsillectomy", "Cataract Surgery", "Kidney Stone Removal / Lithotripsy",
    "Prostate Surgery (TURP / Prostatectomy)", "Varicose Vein Surgery", "Thyroid Surgery",
    "Cesarean Scar Revision / Repair", "Episiotomy Repair", "Perineal Tear Repair", "Fistula Surgery",
    "Breast Surgery (Fibroadenoma / Biopsy)", "Lipoma / Skin Lesion Removal", "Sinus Surgery",
    "Ear / Mastoid Surgery", "Arthroscopy (Knee / Shoulder)", "Retinal / Eye Surgery", "Glaucoma Surgery",
    "Congenital Defect Repair (Pediatric Surgery)", "Proctoscopy / Rectal Surgery", "Emergency Laparotomy",
    "Drainage of Abscess / Minor Emergency Surgery"
];

// --- HELPER FUNCTIONS ---
const getTodayDate = () => new Date().toISOString().split('T')[0];
const getTodayMonth = () => new Date().toISOString().slice(0, 7);

const generateAdmissionNumber = (patients: Patient[]): string => {
    let serialNumber = 1;
    if (patients.length > 0) {
        const lastPatient = patients[patients.length - 1];
        const lastSerial = parseInt(lastPatient.admissionNo);
        if (!isNaN(lastSerial)) {
            serialNumber = lastSerial + 1;
        }
    }
    return String(serialNumber).padStart(4, '0');
};

const generateStaffId = (staff: Staff[]): string => {
    let serialNumber = 1;
    if (staff.length > 0) {
        const lastStaff = staff[staff.length - 1];
        const lastSerial = parseInt(lastStaff.id.split('-').pop() || '0');
        serialNumber = lastSerial + 1;
    }
    return `STAFF-${String(serialNumber).padStart(4, '0')}`;
};

const generatePdf = (
    otSettings: OTSettings,
    title: string,
    headers: string[][],
    body: any[][],
    filename: string
) => {
    const { jsPDF } = (window as any).jspdf;
    const doc = new jsPDF();

    if (otSettings.logo && otSettings.logo.startsWith('data:image')) {
        try {
            doc.addImage(otSettings.logo, 'PNG', 14, 10, 30, 15);
        } catch (e) {
            console.error("Error adding logo to PDF:", e);
        }
    }

    doc.setFontSize(18);
    doc.text(otSettings.name, doc.internal.pageSize.getWidth() / 2, 15, { align: 'center' });
    doc.setFontSize(10);
    doc.text(otSettings.address, doc.internal.pageSize.getWidth() / 2, 22, { align: 'center' });
    doc.text(`Phone: ${otSettings.phone} | Mobile: ${otSettings.mobile}`, doc.internal.pageSize.getWidth() / 2, 27, { align: 'center' });
    doc.setFontSize(14);
    doc.text(title, 14, 40);

    (doc as any).autoTable({
        head: headers,
        body: body,
        startY: 45,
        theme: 'grid',
        headStyles: { fillColor: [44, 111, 187] },
    });

    doc.save(filename);
};

const printReport = (
    otSettings: OTSettings,
    title: string,
    printableContent: HTMLElement | null
) => {
    if (!printableContent) return;

    const headerHtml = `
        <div style="text-align: center; margin-bottom: 20px; font-family: sans-serif;">
            ${otSettings.logo ? `<img src="${otSettings.logo}" style="height: 50px; margin: 0 auto 10px;" />` : ''}
            <h2 style="margin: 0; font-size: 24px;">${otSettings.name}</h2>
            <p style="margin: 5px 0;">${otSettings.address}</p>
            <p style="margin: 5px 0;">Phone: ${otSettings.phone} | Mobile: ${otSettings.mobile}</p>
        </div>
        <h3 style="text-align: center; margin-bottom: 20px; font-size: 20px; font-family: sans-serif;">${title}</h3>
    `;

    const contentToPrint = headerHtml + printableContent.innerHTML;

    const printWindow = window.open('', '', 'height=800,width=1000');
    if (printWindow) {
        printWindow.document.write('<html><head><title>Print Report</title>');
        printWindow.document.write(`
            <style>
                body { font-family: sans-serif; }
                table { width: 100%; border-collapse: collapse; font-size: 12px; }
                th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
                th { background-color: #f2f2f2; }
                .font-semibold { font-weight: 600; }
                .rounded-full { border-radius: 9999px; }
                .px-2 { padding-left: 0.5rem; padding-right: 0.5rem; }
                .py-1 { padding-top: 0.25rem; padding-bottom: 0.25rem; }
                .text-green-700 { color: #047857; }
                .bg-green-100 { background-color: #D1FAE5; }
                .text-yellow-700 { color: #A16207; }
                .bg-yellow-100 { background-color: #FEF9C3; }
            </style>
        `);
        printWindow.document.write('</head><body>');
        printWindow.document.write(contentToPrint);
        printWindow.document.write('</body></html>');
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => {
            printWindow.print();
            printWindow.close();
        }, 500);
    }
};

// --- CONTEXT ---
const AppContext = createContext<AppContextType | null>(null);
export const useAppContext = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useAppContext must be used within an AppProvider');
  return context;
};

// --- UI COMPONENTS ---
const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>((props, ref) => (
  <input ref={ref} {...props} className={`w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#2c6fbb] focus:border-transparent transition duration-200 ${props.className}`} />
));

const Select = (props: React.SelectHTMLAttributes<HTMLSelectElement>) => (
  <select {...props} className={`w-full p-2 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-[#2c6fbb] focus:border-transparent transition duration-200 ${props.className}`} />
);

const Textarea = (props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea {...props} className={`w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#2c6fbb] focus:border-transparent transition duration-200 ${props.className}`} />
);

const Button = ({ children, onClick, className = '', variant = 'primary', type, disabled }: { children?: ReactNode; onClick?: () => void; className?: string; variant?: 'primary' | 'secondary' | 'danger' | 'success'; type?: 'button' | 'submit' | 'reset', disabled?: boolean }) => {
  const baseClasses = 'px-4 py-2 rounded-lg font-semibold transition duration-200 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed';
  const variantClasses = {
    primary: 'bg-[#2c6fbb] text-white hover:bg-[#255a9a]',
    secondary: 'bg-gray-200 text-gray-800 hover:bg-gray-300',
    danger: 'bg-red-500 text-white hover:bg-red-600',
    success: 'bg-green-500 text-white hover:bg-green-600',
  };
  return <button type={type} onClick={onClick} className={`${baseClasses} ${variantClasses[variant]} ${className}`} disabled={disabled}>{children}</button>;
};

const FormSection = ({ title, children }: { title: string, children?: ReactNode }) => (
    <div className="bg-white rounded-xl p-6 mb-6 shadow-lg">
        <h3 className="text-2xl font-bold text-gray-800 mb-4">{title}</h3>
        {children}
    </div>
);

const TableContainer = ({ title, children, search, actions }: { title: string, children?: ReactNode, search?: ReactNode, actions?: ReactNode }) => (
    <div className="bg-white rounded-xl p-6 mb-6 shadow-lg">
        <div className="flex justify-between items-center mb-4 flex-wrap gap-4">
            <h4 className="text-xl font-bold text-gray-700">{title}</h4>
            <div className="flex items-center gap-4">{search}{actions}</div>
        </div>
        <div className="overflow-x-auto">
            <table className="w-full text-sm text-left text-gray-600">
                {children}
            </table>
        </div>
    </div>
);

const TableHead = ({ headers }: { headers: string[] }) => (
    <thead className="text-xs text-gray-700 uppercase bg-gray-50">
        <tr>
            {headers.map(h => <th key={h} scope="col" className="px-6 py-3">{h}</th>)}
        </tr>
    </thead>
);

const ActionButtons = ({ onEdit, onDelete, onPrint }: { onEdit?: () => void; onDelete?: () => void; onPrint?: () => void; }) => (
    <div className="flex gap-3">
        {onPrint && <button onClick={onPrint} className="text-gray-600 hover:text-gray-800"><i className="bi bi-printer"></i></button>}
        {onEdit && <button onClick={onEdit} className="text-blue-600 hover:text-blue-800"><i className="bi bi-pencil-square"></i></button>}
        {onDelete && <button onClick={onDelete} className="text-red-600 hover:text-red-800"><i className="bi bi-trash"></i></button>}
    </div>
);

// --- MODAL COMPONENT ---
interface ModalProps {
    isOpen: boolean;
    onClose: () => void;
    title: string;
    children?: ReactNode;
    footer?: ReactNode;
    size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
}
const Modal = ({ isOpen, onClose, title, children, footer, size = 'md' }: ModalProps) => {
    if (!isOpen) return null;

    const sizeClasses = {
        sm: 'max-w-sm',
        md: 'max-w-md',
        lg: 'max-w-lg',
        xl: 'max-w-xl',
        '2xl': 'max-w-2xl',
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex justify-center items-center" onClick={onClose}>
            <div className={`bg-white rounded-lg shadow-xl w-full ${sizeClasses[size]} m-4`} onClick={e => e.stopPropagation()}>
                <div className="flex justify-between items-center p-4 border-b">
                    <h3 className="text-xl font-semibold text-gray-800">{title}</h3>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
                        <i className="bi bi-x-lg"></i>
                    </button>
                </div>
                <div className="p-6 max-h-[70vh] overflow-y-auto">{children}</div>
                {footer && <div className="flex justify-end items-center p-4 border-t gap-2">{footer}</div>}
            </div>
        </div>
    );
};

// --- AUTHENTICATION & SESSION ---
const InactivityDetector = () => {
    const { setCurrentUser } = useAppContext();
    const logoutTimer = useRef<number | null>(null);

    const logout = useCallback(() => {
        alert("You have been logged out due to inactivity.");
        setCurrentUser(null);
    }, [setCurrentUser]);

    const resetTimer = useCallback(() => {
        if (logoutTimer.current) {
            clearTimeout(logoutTimer.current);
        }
        logoutTimer.current = window.setTimeout(logout, 30 * 60 * 1000); // 30 minutes
    }, [logout]);

    useEffect(() => {
        const events: (keyof WindowEventMap)[] = ['mousemove', 'keydown', 'click', 'scroll'];
        const eventHandler = () => resetTimer();

        events.forEach(event => window.addEventListener(event, eventHandler));
        resetTimer();

        return () => {
            events.forEach(event => window.removeEventListener(event, eventHandler));
            if (logoutTimer.current) {
                clearTimeout(logoutTimer.current);
            }
        };
    }, [resetTimer]);

    return null;
};

const LoginPage = () => {
    const { users, setCurrentUser } = useAppContext();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');

    const handleLogin = (e: React.FormEvent) => {
        e.preventDefault();
        const user = users.find(u => u.email === email && u.password === password);
        if (user) {
            setCurrentUser(user);
            setError('');
        } else {
            setError('Invalid username or password.');
        }
    };
    
    // SVG logo to match the provided image
    const logoSvg = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="280" height="60" viewBox="0 0 280 60"><g transform="translate(5,5)"><path d="M49.62,25.4a19.81,19.81,0,0,1-19.81,19.81A19.81,19.81,0,0,1,10,25.4,19.81,19.81,0,0,1,29.81,5.59a19.81,19.81,0,0,1,19.81,19.81Z" fill="none" stroke="%23c0392b" stroke-miterlimit="10" stroke-width="3"/><path d="M22.11,36.78s6.3-4.3,6.3-9.59-3.48-8-8.1-8-8.1,4-8.1,8c0,5.29,6.3,9.59,6.3,9.59" fill="none" stroke="%23c0392b" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/><path d="M37.52,14s-6.3,4.3-6.3,9.59,3.48,8,8.1,8,8.1-4,8.1-8-6.3-9.59-6.3-9.59" fill="none" stroke="%23c0392b" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/></g><text x="70" y="28" font-family="serif" font-weight="bold" font-size="20" fill="%232c3e50">AL-REHMAN</text><text x="70" y="48" font-family="sans-serif" letter-spacing="0.5" font-size="10" fill="%2334495e">SURGICAL SERVICES CENTER</text></svg>`;

    return (
        <div className="min-h-screen flex items-center justify-center bg-[#e0f2f1] p-4 font-sans">
            <main className="flex w-full max-w-4xl lg:max-w-5xl h-auto md:h-[550px] rounded-2xl shadow-2xl overflow-hidden">
                {/* Left Panel */}
                <div className="w-1/2 relative hidden md:flex flex-col bg-white">
                     <div className="p-8">
                        <img src={logoSvg} alt="Al-Rehman Logo" className="w-60"/>
                    </div>
                    <div className="flex-grow relative bg-[url('https://images.pexels.com/photos/2631746/pexels-photo-2631746.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=1')] bg-cover bg-center">
                        <div className="absolute inset-0 bg-teal-600 bg-opacity-70 flex items-center justify-center text-center p-10">
                            <h2 className="text-4xl font-bold leading-tight text-white">
                                Supporting quality health care in our community since 2022.
                            </h2>
                        </div>
                    </div>
                </div>

                {/* Right Panel */}
                <div className="w-full md:w-1/2 p-8 sm:p-16 relative flex flex-col justify-center bg-white">
                    <div className="absolute top-4 right-4 text-gray-200 opacity-80">
                        <svg width="120" height="120" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M100 0 C100 55.2285 55.2285 100 0 100" stroke="currentColor" strokeWidth="2" />
                            <path d="M100 0 C100 44.1828 65.673 80 20 80" stroke="currentColor" strokeWidth="1.5" />
                        </svg>
                    </div>

                    <div className="w-full max-w-xs mx-auto z-10">
                        <form onSubmit={handleLogin} className="space-y-6">
                            <div>
                                <input
                                    type="text"
                                    aria-label="Username or Email"
                                    placeholder="Username/Email"
                                    value={email}
                                    onChange={e => setEmail(e.target.value)}
                                    required
                                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-gray-400 focus:border-transparent transition"
                                />
                            </div>
                            <div>
                                <input
                                    type="password"
                                    aria-label="Password"
                                    placeholder="Password"
                                    value={password}
                                    onChange={e => setPassword(e.target.value)}
                                    required
                                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-gray-400 focus:border-transparent transition"
                                />
                            </div>

                            {error && <p className="text-red-600 text-sm text-center">{error}</p>}

                            <div className="flex items-center justify-between text-sm pt-1">
                                <label className="flex items-center text-gray-600 cursor-pointer">
                                    <input type="checkbox" className="h-4 w-4 rounded border-gray-300 text-[#d32f2f] focus:ring-[#d32f2f]" />
                                    <span className="ml-2">Remember me</span>
                                </label>
                                <a href="#" className="font-medium text-gray-600 hover:text-[#d32f2f]">
                                    Forgot Passmen
                                </a>
                            </div>

                            <div className="pt-2">
                                <button
                                    type="submit"
                                    className="w-full bg-[#d32f2f] text-white font-bold py-3 px-4 rounded-lg hover:bg-[#b71c1c] transition duration-300 shadow-lg hover:shadow-xl focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#d32f2f]"
                                >
                                    Login to Al-Rehman
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            </main>
        </div>
    );
};


// --- SIDEBAR & HEADER ---
const Sidebar = () => {
    const { activePage, setActivePage, currentUser, setCurrentUser } = useAppContext();
    
    const handleLogout = () => {
        if (window.confirm("Are you sure you want to log out?")) {
            setCurrentUser(null);
        }
    };

    return (
        <div className="bg-gradient-to-b from-[#2c6fbb] to-[#4a90e2] fixed h-screen shadow-lg z-20 w-20 lg:w-64 transition-all duration-300 flex flex-col">
            <div className="flex items-center gap-3 p-4 border-b border-white/20 h-[81px]">
                <div className="bg-white text-[#2c6fbb] rounded-full w-10 h-10 flex items-center justify-center text-xl flex-shrink-0">
                    <i className="bi bi-hospital"></i>
                </div>
                <div className="text-white text-lg font-semibold hidden lg:block overflow-hidden text-ellipsis whitespace-nowrap">OT Management</div>
            </div>
            <nav className="p-2 flex-grow">
                <ul>
                    {SIDEBAR_LINKS.map(link => (
                        <li key={link.key}>
                            <a
                                href="#"
                                onClick={(e) => { e.preventDefault(); setActivePage(link.key); }}
                                className={`flex items-center gap-4 p-3 my-1 rounded-lg transition-all duration-200 ${activePage === link.key ? 'bg-white/20 text-white' : 'text-white/80 hover:bg-white/10 hover:text-white'}`}
                            >
                                <i className={`${link.icon} text-xl w-8 text-center`}></i>
                                <span className="font-medium hidden lg:block">{link.text}</span>
                            </a>
                        </li>
                    ))}
                </ul>
            </nav>
            <div className="p-4 border-t border-white/20">
                <div className="flex items-center gap-3 mb-3">
                    <i className="bi bi-person-circle text-white text-3xl"></i>
                    <div className="hidden lg:block">
                        <p className="text-white font-semibold">{currentUser?.name}</p>
                        <p className="text-white/70 text-sm capitalize">{currentUser?.role}</p>
                    </div>
                </div>
                 <Button onClick={handleLogout} variant="secondary" className="w-full !bg-white/20 !text-white hover:!bg-white/30">
                    <i className="bi bi-box-arrow-left"></i>
                    <span className="hidden lg:block">Logout</span>
                </Button>
            </div>
        </div>
    );
};

const Header = () => {
    const { activePage, currentUser } = useAppContext();
    const currentPage = SIDEBAR_LINKS.find(l => l.key === activePage);
    return (
        <header className="bg-white rounded-xl p-5 mb-6 shadow-lg">
            <div className="flex justify-between items-center">
                <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-3">
                    <i className={currentPage?.icon}></i>
                    {currentPage?.text}
                </h2>
                <div>
                    <span className="text-sm font-semibold text-green-600 bg-green-100 px-3 py-1 rounded-full">
                        Online
                    </span>
                </div>
            </div>
            <p className="text-gray-500 mt-1">Welcome back, {currentUser?.name}! Here's what's happening today.</p>
        </header>
    );
};

// --- DASHBOARD COMPONENTS ---
interface StatCardProps {
    title: string;
    value: string | number;
    icon: string;
    footer: string;
    color: string;
}
const StatCard = ({ title, value, icon, footer, color }: StatCardProps) => {
    return (
        <div className={`rounded-xl p-5 text-white shadow-lg flex flex-col justify-between h-full ${color}`}>
            <div className="flex justify-between items-start">
                <div>
                    <h6 className="font-semibold">{title}</h6>
                    <h3 className="text-3xl font-bold my-2">{value}</h3>
                </div>
                <i className={`${icon} text-4xl opacity-50`}></i>
            </div>
            <p className="text-sm opacity-80 mb-0">{footer}</p>
        </div>
    );
};

const PatientSearch = () => {
    const { patients, operations } = useAppContext();
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<Patient[]>([]);
    const [isFocused, setIsFocused] = useState(false);

    useEffect(() => {
        if (query.length > 0) {
            const filtered = patients.filter(p =>
                p.name.toLowerCase().includes(query.toLowerCase()) ||
                p.admissionNo.includes(query)
            );
            setResults(filtered);
        } else {
            setResults([]);
        }
    }, [query, patients]);

    return (
        <div className="relative max-w-xl mx-auto mb-6" onBlur={() => setTimeout(() => setIsFocused(false), 200)}>
            <div className="relative">
                <i className="bi bi-search absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"></i>
                <Input
                    type="text"
                    placeholder="Search patients by name or admission no..."
                    className="pl-10 text-lg py-3"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onFocus={() => setIsFocused(true)}
                />
                {query && <button onClick={() => setQuery('')} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"><i className="bi bi-x-circle-fill"></i></button>}
            </div>
            {isFocused && query && (
                <div className="absolute top-full left-0 right-0 bg-white border border-gray-200 rounded-b-lg shadow-lg z-10 max-h-80 overflow-y-auto">
                    {results.length > 0 ? (
                        results.map(patient => {
                            const lastOp = operations.filter(op => op.patientId === patient.id).pop();
                            return (
                                <div key={patient.id} className="p-4 hover:bg-gray-100 cursor-pointer border-b last:border-b-0" onClick={() => { /* Implement modal view */ }}>
                                    <p className="font-bold text-[#2c6fbb]">{patient.name}</p>
                                    <p className="text-sm text-gray-500">Admission: {patient.admissionNo} | Last Op: {lastOp?.type || 'None'}</p>
                                </div>
                            );
                        })
                    ) : (
                        <div className="p-4 text-center text-gray-500">No patients found.</div>
                    )}
                </div>
            )}
        </div>
    );
};

const Dashboard = () => {
    const { patients, doctors, operations, setActivePage, otSettings } = useAppContext();
    
    const todayOps = useMemo(() => operations.filter(op => op.date === getTodayDate()), [operations]);

    const stats = useMemo(() => {
        const totalOtIncome = todayOps.reduce((sum, op) => sum + op.otFees + op.roomFees, 0);
        const totalDoctorFees = todayOps.reduce((sum, op) => sum + op.doctorFee, 0);
        return {
            totalPatientsToday: patients.filter(p => p.createdAt.startsWith(getTodayDate())).length,
            totalOtIncome: totalOtIncome,
            netEarning: totalOtIncome - totalDoctorFees,
            opsCompleted: todayOps.length,
        };
    }, [patients, todayOps]);

    const doctorSummary = useMemo(() => {
        const summary: { [key: number]: { doctor: Doctor; ops: number; clinicFees: number; doctorFees: number } } = {};
        todayOps.forEach(op => {
            if (op.doctorId) {
                if (!summary[op.doctorId]) {
                    const doctor = doctors.find(d => d.id === op.doctorId);
                    if (doctor) {
                        summary[op.doctorId] = { doctor, ops: 0, clinicFees: 0, doctorFees: 0 };
                    }
                }
                if (summary[op.doctorId]) {
                    summary[op.doctorId].ops++;
                    summary[op.doctorId].clinicFees += op.otFees + op.roomFees;
                    summary[op.doctorId].doctorFees += op.doctorFee;
                }
            }
        });
        return Object.values(summary);
    }, [todayOps, doctors]);
    
    const handlePrintDailyReport = () => {
        if (todayOps.length === 0) {
            alert("No operations recorded today to print a report.");
            return;
        }

        const tempDiv = document.createElement('div');
        let tableHtml = `
            <table style="width: 100%; border-collapse: collapse;">
                <thead>
                    <tr>
                        <th style="border: 1px solid #ddd; padding: 8px;">Patient</th>
                        <th style="border: 1px solid #ddd; padding: 8px;">Operation</th>
                        <th style="border: 1px solid #ddd; padding: 8px;">Doctor</th>
                        <th style="border: 1px solid #ddd; padding: 8px;">Total Fees</th>
                        <th style="border: 1px solid #ddd; padding: 8px;">Status</th>
                    </tr>
                </thead>
                <tbody>
        `;
        todayOps.forEach(op => {
            const patient = patients.find(p => p.id === op.patientId);
            const doctor = doctors.find(d => d.id === op.doctorId);
            const total = op.otFees + op.roomFees + op.doctorFee;
            tableHtml += `
                <tr>
                    <td style="border: 1px solid #ddd; padding: 8px;">${patient?.name || 'N/A'}</td>
                    <td style="border: 1px solid #ddd; padding: 8px;">${op.type}</td>
                    <td style="border: 1px solid #ddd; padding: 8px;">${doctor?.name || 'N/A'}</td>
                    <td style="border: 1px solid #ddd; padding: 8px;">₨${total.toFixed(2)}</td>
                    <td style="border: 1px solid #ddd; padding: 8px;">${op.status}</td>
                </tr>
            `;
        });
        tableHtml += '</tbody></table>';
        tempDiv.innerHTML = tableHtml;

        printReport(otSettings, `Daily Report for ${getTodayDate()}`, tempDiv);
    };

    return (
        <div>
            <PatientSearch />
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
                <StatCard title="Total Patients Today" value={stats.totalPatientsToday} icon="bi-people" footer="+12% from yesterday" color="bg-gradient-to-br from-[#2c6fbb] to-[#4a90e2]" />
                <StatCard title="Total OT Income" value={`₨${stats.totalOtIncome.toLocaleString()}`} icon="bi-cash-coin" footer="Clinic earnings only" color="bg-gradient-to-br from-green-500 to-emerald-500" />
                <StatCard title="Net Clinic Earning" value={`₨${stats.netEarning.toLocaleString()}`} icon="bi-currency-dollar" footer="After doctor payments" color="bg-gradient-to-br from-amber-500 to-orange-500" />
                <StatCard title="Operations Completed" value={stats.opsCompleted} icon="bi-file-earmark-check" footer="Today's total" color="bg-gradient-to-br from-red-500 to-pink-500" />
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2">
                    <TableContainer title="Doctor-wise Operations Summary">
                        <TableHead headers={['Doctor', 'Specialization', 'Operations', 'Clinic Fees', 'Doctor Fees']} />
                        <tbody>
                            {doctorSummary.map(({ doctor, ops, clinicFees, doctorFees }) => (
                                <tr key={doctor.id} className="bg-white border-b hover:bg-gray-50">
                                    <td className="px-6 py-4 font-medium text-gray-900">{doctor.name}</td>
                                    <td className="px-6 py-4">{doctor.specialization}</td>
                                    <td className="px-6 py-4">{ops}</td>
                                    <td className="px-6 py-4">₨{clinicFees.toLocaleString()}</td>
                                    <td className="px-6 py-4">₨{doctorFees.toLocaleString()}</td>
                                </tr>
                            ))}
                        </tbody>
                    </TableContainer>
                </div>
                <div>
                     <div className="bg-white rounded-xl p-6 shadow-lg">
                        <h4 className="text-xl font-bold text-gray-700 mb-4">Quick Actions</h4>
                        <div className="flex flex-col gap-3">
                            <Button variant="primary" onClick={() => setActivePage('operations')}><i className="bi bi-plus-circle"></i>New Operation</Button>
                            <Button variant="secondary" onClick={() => setActivePage('patients')}><i className="bi bi-person-plus"></i>Add New Patient</Button>
                            <Button variant="success" onClick={handlePrintDailyReport}><i className="bi bi-printer"></i>Print Daily Report</Button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

// --- PATIENT MANAGEMENT ---
const PatientManagement = () => {
    const { patients, setPatients, doctors } = useAppContext();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingPatient, setEditingPatient] = useState<Patient | null>(null);
    const [searchTerm, setSearchTerm] = useState('');

    const filteredPatients = useMemo(() => {
        if (!searchTerm.trim()) {
            return patients;
        }
        const lowercasedQuery = searchTerm.toLowerCase();
        return patients.filter(p =>
            p.name.toLowerCase().includes(lowercasedQuery) ||
            p.admissionNo.includes(lowercasedQuery)
        );
    }, [patients, searchTerm]);

    const openModalForNew = () => {
        setEditingPatient(null);
        setIsModalOpen(true);
    };

    const openModalForEdit = (patient: Patient) => {
        setEditingPatient(patient);
        setIsModalOpen(true);
    };

    const handleDelete = (id: number) => {
        if (window.confirm('Are you sure you want to delete this patient? This cannot be undone.')) {
            setPatients(prev => prev.filter(p => p.id !== id));
        }
    };
    
    return (
        <div>
            <div className="mb-4 text-right">
                <Button onClick={openModalForNew}><i className="bi bi-plus-circle"></i>Add New Patient</Button>
            </div>
            <TableContainer 
                title="Patient List"
                search={
                    <div className="relative w-64">
                         <i className="bi bi-search absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"></i>
                        <Input 
                            placeholder="Search by name or admission..." 
                            value={searchTerm} 
                            onChange={e => setSearchTerm(e.target.value)}
                            className="pl-9"
                        />
                    </div>
                }
            >
                <TableHead headers={['Admission', 'Name', 'Age/Gender', 'Phone', 'Diagnosis', 'Referred Doctor', 'Actions']} />
                <tbody>
                    {filteredPatients.map(p => (
                        <tr key={p.id} className="bg-white border-b hover:bg-gray-50">
                            <td className="px-6 py-4 font-bold text-gray-900">{p.admissionNo}</td>
                            <td className="px-6 py-4">{p.name}</td>
                            <td className="px-6 py-4">{p.age}/{p.gender}</td>
                            <td className="px-6 py-4">{p.phone}</td>
                            <td className="px-6 py-4">{p.diagnosis}</td>
                            <td className="px-6 py-4">{doctors.find(d => d.id === p.referredDoctorId)?.name || 'N/A'}</td>
                            <td className="px-6 py-4">
                                <ActionButtons onEdit={() => openModalForEdit(p)} onDelete={() => handleDelete(p.id)} />
                            </td>
                        </tr>
                    ))}
                </tbody>
            </TableContainer>
            {isModalOpen && <PatientFormModal patient={editingPatient} onClose={() => setIsModalOpen(false)} />}
        </div>
    );
};

const PatientFormModal = ({ patient, onClose }: { patient: Patient | null, onClose: () => void }) => {
    const { patients, setPatients, doctors } = useAppContext();
    const [formData, setFormData] = useState<Omit<Patient, 'id' | 'createdAt'>>({
        admissionNo: patient?.admissionNo || generateAdmissionNumber(patients),
        name: patient?.name || '',
        age: patient?.age || 0,
        gender: patient?.gender || '',
        cnic: patient?.cnic || '',
        phone: patient?.phone || '',
        diagnosis: patient?.diagnosis || '',
        address: patient?.address || '',
        referredDoctorId: patient?.referredDoctorId || null,
    });
    
    const [errors, setErrors] = useState<Record<string, string>>({});

    const validate = (): boolean => {
        const newErrors: Record<string, string> = {};
        if (!formData.name.trim()) newErrors.name = "Patient name is required.";
        if (!formData.age || formData.age <= 0 || formData.age > 120) newErrors.age = "Enter a valid age.";
        if (!formData.gender) newErrors.gender = "Gender is required.";
        if (!/^\d{10,12}$/.test(formData.phone.replace(/\D/g, ''))) newErrors.phone = "Enter a valid phone number.";
        if (!/^\d{5}-\d{7}-\d{1}$/.test(formData.cnic)) newErrors.cnic = "Invalid CNIC format. Use XXXXX-XXXXXXX-X.";
        if (!formData.diagnosis.trim()) newErrors.diagnosis = "Diagnosis is required.";
        if (!formData.address.trim()) newErrors.address = "Address is required.";
        
        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };


    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleCnicChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        const digitsOnly = value.replace(/\D/g, '');
        let formattedCnic = digitsOnly;

        if (digitsOnly.length > 5) {
            formattedCnic = `${digitsOnly.slice(0, 5)}-${digitsOnly.slice(5, 12)}`;
        }
        if (digitsOnly.length > 12) {
            formattedCnic = `${digitsOnly.slice(0, 5)}-${digitsOnly.slice(5, 12)}-${digitsOnly.slice(12, 13)}`;
        }

        setFormData(prev => ({ ...prev, cnic: formattedCnic }));
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!validate()) {
            return;
        }

        if (patient) {
            setPatients(prev => prev.map(p => p.id === patient.id ? { ...patient, ...formData, age: Number(formData.age), referredDoctorId: Number(formData.referredDoctorId) || null, } : p));
        } else {
            const newPatient: Patient = {
                id: Date.now(),
                ...formData,
                age: Number(formData.age),
                referredDoctorId: Number(formData.referredDoctorId) || null,
                createdAt: new Date().toISOString()
            };
            setPatients(prev => [...prev, newPatient]);
        }
        onClose();
    };

    return (
        <Modal isOpen={true} onClose={onClose} title={patient ? 'Edit Patient' : 'Add New Patient'} size="lg">
            <form onSubmit={handleSubmit}>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Admission Number</label>
                        <Input type="text" name="admissionNo" value={formData.admissionNo} onChange={handleChange} readOnly required />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Patient Name</label>
                        <Input type="text" name="name" value={formData.name} onChange={handleChange} required />
                         {errors.name && <p className="text-red-500 text-xs mt-1">{errors.name}</p>}
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Age</label>
                        <Input type="number" name="age" value={formData.age} onChange={handleChange} required />
                         {errors.age && <p className="text-red-500 text-xs mt-1">{errors.age}</p>}
                    </div>
                     <div>
                        <label className="block text-sm font-medium text-gray-700">Gender</label>
                        <Select name="gender" value={formData.gender} onChange={handleChange} required>
                            <option value="">Select</option>
                            <option value="Male">Male</option>
                            <option value="Female">Female</option>
                            <option value="Other">Other</option>
                        </Select>
                         {errors.gender && <p className="text-red-500 text-xs mt-1">{errors.gender}</p>}
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Phone</label>
                        <Input type="tel" name="phone" value={formData.phone} onChange={handleChange} required />
                         {errors.phone && <p className="text-red-500 text-xs mt-1">{errors.phone}</p>}
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700">CNIC</label>
                        <Input
                            type="text"
                            name="cnic"
                            value={formData.cnic}
                            onChange={handleCnicChange}
                            required
                            placeholder="XXXXX-XXXXXXX-X"
                            maxLength={15}
                        />
                         {errors.cnic && <p className="text-red-500 text-xs mt-1">{errors.cnic}</p>}
                    </div>
                    <div className="md:col-span-2">
                        <label className="block text-sm font-medium text-gray-700">Diagnosis</label>
                        <Input type="text" name="diagnosis" value={formData.diagnosis} onChange={handleChange} required />
                         {errors.diagnosis && <p className="text-red-500 text-xs mt-1">{errors.diagnosis}</p>}
                    </div>
                    <div className="md:col-span-2">
                        <label className="block text-sm font-medium text-gray-700">Address</label>
                        <Textarea name="address" value={formData.address} onChange={handleChange} rows={2} />
                         {errors.address && <p className="text-red-500 text-xs mt-1">{errors.address}</p>}
                    </div>
                    <div className="md:col-span-2">
                        <label className="block text-sm font-medium text-gray-700">Referred Doctor</label>
                        <Select name="referredDoctorId" value={formData.referredDoctorId || ''} onChange={handleChange}>
                            <option value="">Select Doctor</option>
                            {doctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                        </Select>
                    </div>
                </div>
                 <div className="mt-6 flex justify-end gap-3">
                    <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
                    <Button type="submit" variant="primary">Save Patient</Button>
                </div>
            </form>
        </Modal>
    );
};

// --- DOCTOR MANAGEMENT ---
const DoctorFormModal = ({ doctor, onClose }: { doctor: Doctor | null, onClose: () => void }) => {
    const { setDoctors } = useAppContext();
    const [formData, setFormData] = useState({
        name: doctor?.name || '',
        specialization: doctor?.specialization || '',
        contact: doctor?.contact || '',
        operationFee: doctor?.operationFee || 0,
    });

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value, type } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: type === 'number' ? parseFloat(value) || 0 : value
        }));
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (formData.name.trim() === '' || formData.specialization.trim() === '' || formData.contact.trim() === '') {
            alert('Please fill all required fields.');
            return;
        }

        if (doctor) {
            setDoctors(prev => prev.map(d => d.id === doctor.id ? { ...d, ...formData, operationFee: Number(formData.operationFee) } : d));
        } else {
            const newDoctor: Doctor = {
                id: Date.now(),
                ...formData,
                operationFee: Number(formData.operationFee)
            };
            setDoctors(prev => [...prev, newDoctor]);
        }
        onClose();
    };

    return (
        <Modal isOpen={true} onClose={onClose} title={doctor ? 'Edit Doctor' : 'Add New Doctor'}>
            <form onSubmit={handleSubmit}>
                <div className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Doctor Name</label>
                        <Input name="name" value={formData.name} onChange={handleChange} required />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Specialization</label>
                        <Input name="specialization" value={formData.specialization} onChange={handleChange} required />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Contact Number</label>
                        <Input type="tel" name="contact" value={formData.contact} onChange={handleChange} required />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Operation Fee (PKR)</label>
                        <Input type="number" name="operationFee" value={formData.operationFee} onChange={handleChange} required min="0" step="1" />
                    </div>
                </div>
                <div className="mt-6 flex justify-end gap-3">
                    <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
                    <Button type="submit" variant="primary">{doctor ? 'Update Doctor' : 'Add Doctor'}</Button>
                </div>
            </form>
        </Modal>
    );
};

const DoctorManagement = () => {
    const { doctors, setDoctors } = useAppContext();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingDoctor, setEditingDoctor] = useState<Doctor | null>(null);

    const openModalForNew = () => {
        setEditingDoctor(null);
        setIsModalOpen(true);
    };

    const openModalForEdit = (doctor: Doctor) => {
        setEditingDoctor(doctor);
        setIsModalOpen(true);
    };

    const handleDelete = (id: number) => {
        if (window.confirm('Are you sure you want to delete this doctor?')) {
            setDoctors(prev => prev.filter(d => d.id !== id));
        }
    };

    return (
        <div>
            <div className="mb-4 text-right">
                <Button onClick={openModalForNew}><i className="bi bi-plus-circle"></i> Add New Doctor</Button>
            </div>
            <TableContainer title="Doctor List">
                <TableHead headers={['ID', 'Name', 'Specialization', 'Contact', 'Operation Fee', 'Actions']} />
                <tbody>
                    {doctors.map(d => (
                        <tr key={d.id} className="bg-white border-b hover:bg-gray-50">
                            <td className="px-6 py-4 font-bold text-gray-900">{d.id}</td>
                            <td className="px-6 py-4">{d.name}</td>
                            <td className="px-6 py-4">{d.specialization}</td>
                            <td className="px-6 py-4">{d.contact}</td>
                            <td className="px-6 py-4">₨{d.operationFee.toLocaleString()}</td>
                            <td className="px-6 py-4">
                                <ActionButtons onEdit={() => openModalForEdit(d)} onDelete={() => handleDelete(d.id)} />
                            </td>
                        </tr>
                    ))}
                </tbody>
            </TableContainer>
            {isModalOpen && <DoctorFormModal doctor={editingDoctor} onClose={() => setIsModalOpen(false)} />}
        </div>
    );
};

// --- ROOM MANAGEMENT ---
const RoomFormModal = ({ room, onClose }: { room: Room | null, onClose: () => void }) => {
    const { setRooms } = useAppContext();
    const [formData, setFormData] = useState({
        roomNo: room?.roomNo || '',
        type: room?.type || '',
        dailyCharges: room?.dailyCharges || 0,
        available: room?.available !== undefined ? room.available : true,
    });

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const target = e.target;
        const { name, value, type } = target;
        
        if (type === 'checkbox') {
            const { checked } = target as HTMLInputElement;
            setFormData(prev => ({ ...prev, [name]: checked }));
        } else {
            setFormData(prev => ({ ...prev, [name]: value }));
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!formData.roomNo || !formData.type) {
            alert('Please fill all required fields.');
            return;
        }

        if (room) {
            setRooms(prev => prev.map(r => r.id === room.id ? { ...r, ...formData, type: formData.type as Room['type'], dailyCharges: Number(formData.dailyCharges) } : r));
        } else {
            const newRoom: Room = {
                id: Date.now(),
                ...formData,
                type: formData.type as Room['type'],
                dailyCharges: Number(formData.dailyCharges)
            };
            setRooms(prev => [...prev, newRoom]);
        }
        onClose();
    };

    return (
        <Modal isOpen={true} onClose={onClose} title={room ? 'Edit Room/Ward' : 'Add New Room/Ward'}>
            <form onSubmit={handleSubmit}>
                <div className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Room No / Ward Name</label>
                        <Input name="roomNo" value={formData.roomNo} onChange={handleChange} required />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Room Type</label>
                        <Select name="type" value={formData.type} onChange={handleChange} required>
                            <option value="">Select Type</option>
                            <option value="General">General</option>
                            <option value="Private">Private</option>
                            <option value="ICU">ICU</option>
                        </Select>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Daily Charges (PKR)</label>
                        <Input type="number" name="dailyCharges" value={formData.dailyCharges} onChange={handleChange} required min="0" />
                    </div>
                    <div className="flex items-center gap-2 pt-2">
                        <input type="checkbox" id="available" name="available" checked={formData.available} onChange={handleChange} className="h-4 w-4 rounded border-gray-300 text-[#2c6fbb] focus:ring-[#2c6fbb]" />
                        <label htmlFor="available" className="text-sm font-medium text-gray-700">Available</label>
                    </div>
                </div>
                 <div className="mt-6 flex justify-end gap-3">
                    <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
                    <Button type="submit" variant="primary">{room ? 'Update Room' : 'Add Room'}</Button>
                </div>
            </form>
        </Modal>
    );
};


const RoomManagement = () => {
    const { rooms, setRooms } = useAppContext();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingRoom, setEditingRoom] = useState<Room | null>(null);

    const openModalForNew = () => {
        setEditingRoom(null);
        setIsModalOpen(true);
    };

    const openModalForEdit = (room: Room) => {
        setEditingRoom(room);
        setIsModalOpen(true);
    };

    const handleDelete = (id: number) => {
        if (window.confirm('Are you sure you want to delete this room?')) {
            setRooms(prev => prev.filter(r => r.id !== id));
        }
    };

    return (
        <div>
            <div className="mb-4 text-right">
                <Button onClick={openModalForNew}><i className="bi bi-plus-circle"></i> Add New Room/Ward</Button>
            </div>
            <TableContainer title="Room List">
                <TableHead headers={['ID', 'Room No', 'Type', 'Daily Charges', 'Status', 'Actions']} />
                <tbody>
                    {rooms.map(r => (
                        <tr key={r.id} className="bg-white border-b hover:bg-gray-50">
                            <td className="px-6 py-4 font-bold text-gray-900">{r.id}</td>
                            <td className="px-6 py-4">{r.roomNo}</td>
                            <td className="px-6 py-4">{r.type}</td>
                            <td className="px-6 py-4">₨{r.dailyCharges.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                            <td className="px-6 py-4">
                                {r.available 
                                    ? <span className="px-2 py-1 font-semibold leading-tight text-green-700 bg-green-100 rounded-full">Available</span> 
                                    : <span className="px-2 py-1 font-semibold leading-tight text-red-700 bg-red-100 rounded-full">Occupied</span>
                                }
                            </td>
                            <td className="px-6 py-4">
                                <ActionButtons onEdit={() => openModalForEdit(r)} onDelete={() => handleDelete(r.id)} />
                            </td>
                        </tr>
                    ))}
                </tbody>
            </TableContainer>
            {isModalOpen && <RoomFormModal room={editingRoom} onClose={() => setIsModalOpen(false)} />}
        </div>
    );
};


// --- OT MANAGEMENT ---
const OperationSlipModal = ({ operation, onClose }: { operation: Operation | null, onClose: () => void }) => {
    const { otSettings, patients, doctors, rooms } = useAppContext();
    const patient = patients.find(p => p.id === operation?.patientId);
    const doctor = doctors.find(d => d.id === operation?.doctorId);
    const room = rooms.find(r => r.id === operation?.roomId);

    const handlePrint = () => {
        const slipContent = document.getElementById('operation-slip-content');
        if (slipContent) {
            const printWindow = window.open('', '', 'height=800,width=1000');
            if (printWindow) {
                printWindow.document.write('<html><head><title>Operation Slip</title>');
                printWindow.document.write('<script src="https://cdn.tailwindcss.com"></script>');
                printWindow.document.write('<style>body { font-family: sans-serif; -webkit-print-color-adjust: exact; } @page { margin: 20px; }</style>');
                printWindow.document.write('</head><body class="p-4">');
                printWindow.document.write(slipContent.innerHTML);
                printWindow.document.write('</body></html>');
                printWindow.document.close();
                printWindow.focus();
                setTimeout(() => {
                    printWindow.print();
                    printWindow.close();
                }, 500);
            }
        }
    };

    if (!operation) return null;

    const totalFees = operation.otFees + operation.roomFees + operation.doctorFee;

    return (
        <Modal isOpen={true} onClose={onClose} title="Operation Slip / Invoice" size="lg">
            <div id="operation-slip-content" className="p-4">
                <div className="text-center mb-6">
                    {otSettings.logo && <img src={otSettings.logo} alt="logo" className="mx-auto h-16 mb-2" />}
                    <h3 className="text-2xl font-bold">{otSettings.name}</h3>
                    <p className="text-sm text-gray-500">{otSettings.registrationNumber}</p>
                    <p className="text-sm text-gray-500">{otSettings.address}</p>
                    <p className="text-sm text-gray-500">Phone: {otSettings.phone} | Mobile: {otSettings.mobile}</p>
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm mb-4 border-t border-b py-4">
                    <div><strong>Patient Name:</strong> {patient?.name || 'N/A'}</div>
                    <div><strong>Doctor:</strong> {doctor?.name || 'N/A'}</div>
                    <div><strong>Admission No:</strong> {patient?.admissionNo || 'N/A'}</div>
                    <div><strong>Operation Date:</strong> {operation.date}</div>
                    <div><strong>Age/Gender:</strong> {patient ? `${patient.age}/${patient.gender}` : 'N/A'}</div>
                    <div><strong>Room/Ward:</strong> {room?.roomNo || 'N/A'}</div>
                    <div className="col-span-2"><strong>Operation Type:</strong> {operation.type}</div>
                </div>

                <h4 className="font-semibold mb-2">Fees Breakdown:</h4>
                <table className="w-full text-left text-sm">
                    <thead className="bg-gray-100">
                        <tr>
                            <th className="p-2">Description</th>
                            <th className="p-2 text-right">Amount (PKR)</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr className="border-b">
                            <td className="p-2">OT Fees</td>
                            <td className="p-2 text-right">{operation.otFees.toFixed(2)}</td>
                        </tr>
                        <tr className="border-b">
                            <td className="p-2">Room/Ward Fees</td>
                            <td className="p-2 text-right">{operation.roomFees.toFixed(2)}</td>
                        </tr>
                        <tr className="border-b">
                            <td className="p-2">Doctor Fee</td>
                            <td className="p-2 text-right">{operation.doctorFee.toFixed(2)}</td>
                        </tr>
                    </tbody>
                    <tfoot className="font-bold">
                        <tr>
                            <td className="p-2 text-lg">Total Amount</td>
                            <td className="p-2 text-right text-lg">₨{totalFees.toFixed(2)}</td>
                        </tr>
                    </tfoot>
                </table>
                 <div className="text-right mt-4">
                    <strong>Payment Status:</strong> 
                    <span className={`font-semibold ml-2 px-2 py-1 rounded-full ${operation.status === 'Paid' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                        {operation.status}
                    </span>
                </div>
            </div>
             <div className="mt-6 flex justify-end gap-3 p-4 border-t">
                <Button variant="secondary" onClick={onClose}>Close</Button>
                <Button variant="primary" onClick={handlePrint}><i className="bi bi-printer"></i> Print Slip</Button>
            </div>
        </Modal>
    );
};


const OperationFormModal = ({ operation, onClose }: { operation: Operation | null, onClose: () => void }) => {
    const { setOperations, patients, doctors, rooms } = useAppContext();
    
    const [formData, setFormData] = useState({
        patientId: operation?.patientId || null,
        doctorId: operation?.doctorId || null,
        roomId: operation?.roomId || null,
        type: operation?.type || '',
        date: operation?.date || getTodayDate(),
        notes: operation?.notes || '',
        otFees: operation?.otFees || 0,
        roomFees: operation?.roomFees || 0,
        doctorFee: operation?.doctorFee || 0,
        status: operation?.status || 'Paid',
    });

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
        const { name, value, type } = e.target;
        const isNumberField = ['patientId', 'doctorId', 'roomId', 'otFees', 'roomFees', 'doctorFee'].includes(name);
        setFormData(prev => ({
            ...prev,
            [name]: isNumberField ? (value ? Number(value) : null) : value
        }));
    };
    
    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!formData.patientId || !formData.doctorId || !formData.roomId || !formData.type) {
            alert('Please fill all required fields.');
            return;
        }

        if (operation) {
            setOperations(prev => prev.map(op => op.id === operation.id ? { ...op, ...formData } : op));
        } else {
            const newOperation: Operation = {
                id: Date.now(),
                ...formData,
                status: formData.status as PaymentStatus,
            };
            setOperations(prev => [...prev, newOperation]);
        }
        onClose();
    };

    return (
        <Modal isOpen={true} onClose={onClose} title={operation ? 'Edit Operation Record' : 'Add New Operation Record'} size="2xl">
            <form onSubmit={handleSubmit}>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Patient</label>
                        <Select name="patientId" value={formData.patientId || ''} onChange={handleChange} required>
                            <option value="">Select Patient</option>
                            {patients.map(p => <option key={p.id} value={p.id}>{p.admissionNo} - {p.name}</option>)}
                        </Select>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Doctor</label>
                        <Select name="doctorId" value={formData.doctorId || ''} onChange={handleChange} required>
                            <option value="">Select Doctor</option>
                            {doctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                        </Select>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Room/Ward</label>
                        <Select name="roomId" value={formData.roomId || ''} onChange={handleChange} required>
                            <option value="">Select Room</option>
                            {rooms.filter(r => r.available).map(r => <option key={r.id} value={r.id}>{r.roomNo}</option>)}
                        </Select>
                    </div>
                    <div className="md:col-span-2">
                        <label className="block text-sm font-medium text-gray-700">Operation Type</label>
                         <Select name="type" value={formData.type} onChange={handleChange} required>
                            <option value="">Select Operation Type</option>
                            {OPERATION_TYPES.map(type => <option key={type} value={type}>{type}</option>)}
                        </Select>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700">OT Date</label>
                        <Input type="date" name="date" value={formData.date} onChange={handleChange} required />
                    </div>
                    <div className="md:col-span-3">
                        <label className="block text-sm font-medium text-gray-700">Notes</label>
                        <Textarea name="notes" value={formData.notes} onChange={handleChange} rows={2} />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700">OT Fees (PKR)</label>
                        <Input type="number" name="otFees" value={formData.otFees} onChange={handleChange} min="0" required />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Room/Ward Fees (PKR)</label>
                        <Input type="number" name="roomFees" value={formData.roomFees} onChange={handleChange} min="0" required />
                    </div>
                     <div>
                        <label className="block text-sm font-medium text-gray-700">Doctor Fee (PKR)</label>
                        <Input type="number" name="doctorFee" value={formData.doctorFee} onChange={handleChange} min="0" required />
                    </div>
                     <div className="md:col-span-3">
                        <label className="block text-sm font-medium text-gray-700">Payment Status</label>
                        <Select name="status" value={formData.status} onChange={handleChange} required>
                            <option value="Paid">Paid</option>
                            <option value="Pending">Pending</option>
                        </Select>
                    </div>
                </div>
                 <div className="mt-6 flex justify-end gap-3">
                    <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
                    <Button type="submit" variant="primary">{operation ? 'Update Operation' : 'Record Operation'}</Button>
                </div>
            </form>
        </Modal>
    );
};


const OperationManagement = () => {
    const { operations, setOperations, patients, doctors, rooms } = useAppContext();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingOperation, setEditingOperation] = useState<Operation | null>(null);
    const [viewingSlip, setViewingSlip] = useState<Operation | null>(null);

    const openModalForNew = () => {
        setEditingOperation(null);
        setIsModalOpen(true);
    };

    const openModalForEdit = (op: Operation) => {
        setEditingOperation(op);
        setIsModalOpen(true);
    };

    const handleDelete = (id: number) => {
        if (window.confirm('Are you sure you want to delete this operation record?')) {
            setOperations(prev => prev.filter(op => op.id !== id));
        }
    };
    
    return (
        <div>
            <div className="mb-4 text-right">
                <Button onClick={openModalForNew}><i className="bi bi-plus-circle"></i> Add New Operation</Button>
            </div>
            <TableContainer title="Operation Records">
                <TableHead headers={['ID', 'Patient', 'Operation Type', 'Doctor', 'Room', 'OT Date', 'OT Fees', 'Room Fees', 'Doctor Fee', 'Total', 'Status', 'Actions']} />
                <tbody>
                    {operations.map(op => {
                        const patient = patients.find(p => p.id === op.patientId);
                        const doctor = doctors.find(d => d.id === op.doctorId);
                        const room = rooms.find(r => r.id === op.roomId);
                        const total = op.otFees + op.roomFees + op.doctorFee;
                        return (
                            <tr key={op.id} className="bg-white border-b hover:bg-gray-50">
                                <td className="px-6 py-4 font-bold text-gray-900">{op.id}</td>
                                <td className="px-6 py-4">{patient?.name || 'N/A'}</td>
                                <td className="px-6 py-4">{op.type}</td>
                                <td className="px-6 py-4">{doctor?.name || 'N/A'}</td>
                                <td className="px-6 py-4">{room?.roomNo || 'N/A'}</td>
                                <td className="px-6 py-4">{op.date}</td>
                                <td className="px-6 py-4">₨{op.otFees.toFixed(2)}</td>
                                <td className="px-6 py-4">₨{op.roomFees.toFixed(2)}</td>
                                <td className="px-6 py-4">₨{op.doctorFee.toFixed(2)}</td>
                                <td className="px-6 py-4 font-semibold">₨{total.toFixed(2)}</td>
                                <td className="px-6 py-4">
                                     {op.status === 'Paid'
                                        ? <span className="px-2 py-1 font-semibold leading-tight text-green-700 bg-green-100 rounded-full">{op.status}</span> 
                                        : <span className="px-2 py-1 font-semibold leading-tight text-yellow-700 bg-yellow-100 rounded-full">{op.status}</span>
                                    }
                                </td>
                                <td className="px-6 py-4">
                                    <ActionButtons 
                                        onEdit={() => openModalForEdit(op)} 
                                        onDelete={() => handleDelete(op.id)}
                                        onPrint={() => setViewingSlip(op)}
                                    />
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </TableContainer>
            {isModalOpen && <OperationFormModal operation={editingOperation} onClose={() => setIsModalOpen(false)} />}
            {viewingSlip && <OperationSlipModal operation={viewingSlip} onClose={() => setViewingSlip(null)} />}
        </div>
    );
};

// --- STAFF MANAGEMENT ---
const StaffFormModal = ({ staffMember, onClose }: { staffMember: Staff | null, onClose: () => void }) => {
    const { staff, setStaff } = useAppContext();
    const [formData, setFormData] = useState({
        id: staffMember?.id || generateStaffId(staff),
        name: staffMember?.name || '',
        designation: staffMember?.designation || '',
        dutyTiming: staffMember?.dutyTiming || '',
        contact: staffMember?.contact || '',
        cnic: staffMember?.cnic || '',
        address: staffMember?.address || '',
        joiningDate: staffMember?.joiningDate || getTodayDate(),
        salary: staffMember?.salary || 0,
        remarks: staffMember?.remarks || '',
    });

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value, type } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: type === 'number' ? parseFloat(value) || 0 : value
        }));
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        // Add validation if needed
        if (staffMember) {
            setStaff(prev => prev.map(s => s.id === staffMember.id ? { ...s, ...formData } : s));
        } else {
            setStaff(prev => [...prev, formData]);
        }
        onClose();
    };
    
    return (
        <Modal isOpen={true} onClose={onClose} title={staffMember ? 'Edit Staff Member' : 'Add New Staff Member'} size="2xl">
            <form onSubmit={handleSubmit}>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Staff ID</label>
                        <Input name="id" value={formData.id} readOnly />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Full Name</label>
                        <Input name="name" value={formData.name} onChange={handleChange} required />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Designation</label>
                        <Input name="designation" value={formData.designation} onChange={handleChange} required />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Duty Timing</label>
                        <Input name="dutyTiming" value={formData.dutyTiming} onChange={handleChange} placeholder="e.g., 9 AM - 5 PM" />
                    </div>
                     <div>
                        <label className="block text-sm font-medium text-gray-700">Contact</label>
                        <Input type="tel" name="contact" value={formData.contact} onChange={handleChange} required />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700">CNIC</label>
                        <Input name="cnic" value={formData.cnic} onChange={handleChange} />
                    </div>
                     <div className="md:col-span-2">
                        <label className="block text-sm font-medium text-gray-700">Address</label>
                        <Textarea name="address" value={formData.address} onChange={handleChange} rows={2} />
                    </div>
                     <div>
                        <label className="block text-sm font-medium text-gray-700">Joining Date</label>
                        <Input type="date" name="joiningDate" value={formData.joiningDate} onChange={handleChange} required />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Monthly Salary (PKR)</label>
                        <Input type="number" name="salary" value={formData.salary} onChange={handleChange} required min="0" />
                    </div>
                     <div className="md:col-span-2">
                        <label className="block text-sm font-medium text-gray-700">Remarks</label>
                        <Textarea name="remarks" value={formData.remarks} onChange={handleChange} rows={2} />
                    </div>
                </div>
                <div className="mt-6 flex justify-end gap-3">
                    <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
                    <Button type="submit" variant="primary">{staffMember ? 'Update Staff' : 'Add Staff'}</Button>
                </div>
            </form>
        </Modal>
    );
};

const SalarySlipModal = ({ salary, onClose }: { salary: Salary | null, onClose: () => void }) => {
    const { staff, otSettings } = useAppContext();
    const staffMember = staff.find(s => s.id === salary?.staffId);

    const handlePrint = () => {
        const slipContent = document.getElementById('salary-slip-content');
        if (slipContent) {
            const printWindow = window.open('', '', 'height=600,width=800');
            printWindow?.document.write('<html><head><title>Salary Slip</title>');
            printWindow?.document.write('<script src="https://cdn.tailwindcss.com"></script>');
            printWindow?.document.write('</head><body>');
            printWindow?.document.write(slipContent.innerHTML);
            printWindow?.document.write('</body></html>');
            printWindow?.document.close();
            setTimeout(() => {
                printWindow?.print();
            }, 500);
        }
    };
    
    if (!salary || !staffMember) return null;

    return (
        <Modal isOpen={true} onClose={onClose} title="Salary Slip" size="lg">
            <div id="salary-slip-content" className="p-4">
                <div className="text-center mb-6">
                    {otSettings.logo && <img src={otSettings.logo} alt="logo" className="mx-auto h-16 mb-2" />}
                    <h3 className="text-2xl font-bold">{otSettings.name}</h3>
                    <p className="text-sm text-gray-500">{otSettings.address}</p>
                    <p className="text-sm text-gray-500">Phone: {otSettings.phone} | Mobile: {otSettings.mobile}</p>
                </div>
                <h4 className="text-xl font-semibold text-center mb-4 border-t border-b py-2">Salary Slip for {new Date(salary.month + '-02').toLocaleString('default', { month: 'long', year: 'numeric' })}</h4>
                <div className="grid grid-cols-2 gap-4 text-sm mb-4">
                    <div><strong>Staff ID:</strong> {staffMember.id}</div>
                    <div><strong>Name:</strong> {staffMember.name}</div>
                    <div><strong>Designation:</strong> {staffMember.designation}</div>
                    <div><strong>Joining Date:</strong> {staffMember.joiningDate}</div>
                </div>
                <table className="w-full text-left">
                    <thead className="bg-gray-100">
                        <tr>
                            <th className="p-2">Description</th>
                            <th className="p-2 text-right">Amount (PKR)</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr className="border-b">
                            <td className="p-2">Basic Salary</td>
                            <td className="p-2 text-right">{salary.amount.toFixed(2)}</td>
                        </tr>
                    </tbody>
                    <tfoot className="font-bold">
                        <tr>
                            <td className="p-2">Total Salary</td>
                            <td className="p-2 text-right">₨{salary.amount.toFixed(2)}</td>
                        </tr>
                    </tfoot>
                 <div className="text-right mt-4">
                    <strong>Status:</strong> <span className={`font-semibold ${salary.status === 'Paid' ? 'text-green-600' : 'text-yellow-600'}`}>{salary.status}</span>
                </div>
            </div>
            <div className="mt-6 flex justify-end gap-3 p-4 border-t">
                <Button variant="secondary" onClick={onClose}>Close</Button>
                <Button variant="primary" onClick={handlePrint}><i className="bi bi-printer"></i> Print Slip</Button>
            </div>
        </Modal>
    );
};


const StaffManagement = () => {
    const { staff, setStaff, attendance, setAttendance, salaries, setSalaries } = useAppContext();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingStaff, setEditingStaff] = useState<Staff | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [attendanceDate, setAttendanceDate] = useState(getTodayDate());
    
    const [salaryStaff, setSalaryStaff] = useState('');
    const [salaryMonth, setSalaryMonth] = useState(getTodayMonth());
    const [salaryStatus, setSalaryStatus] = useState<PaymentStatus>('Paid');
    const [viewingSalary, setViewingSalary] = useState<Salary | null>(null);

    const filteredStaff = useMemo(() => {
        return staff.filter(s =>
            s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
            s.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
            s.designation.toLowerCase().includes(searchTerm.toLowerCase())
        );
    }, [staff, searchTerm]);
    
    const openModalForNew = () => {
        setEditingStaff(null);
        setIsModalOpen(true);
    };

    const openModalForEdit = (staffMember: Staff) => {
        setEditingStaff(staffMember);
        setIsModalOpen(true);
    };

    const handleDelete = (id: string) => {
        if (window.confirm('Are you sure? This will also remove their attendance and salary records.')) {
            setStaff(prev => prev.filter(s => s.id !== id));
            setAttendance(prev => prev.filter(a => a.staffId !== id));
            setSalaries(prev => prev.filter(s => s.staffId !== id));
        }
    };
    
    const handleAttendanceChange = (staffId: string, status: AttendanceStatus) => {
        setAttendance(prev => {
            const existingIndex = prev.findIndex(a => a.staffId === staffId && a.date === attendanceDate);
            const newAttendance = [...prev];
            if (existingIndex > -1) {
                newAttendance[existingIndex] = { ...newAttendance[existingIndex], status };
            } else {
                newAttendance.push({ staffId, date: attendanceDate, status });
            }
            return newAttendance;
        });
    };

    const handleRecordSalary = () => {
        if (!salaryStaff || !salaryMonth) {
            alert('Please select staff and month.');
            return;
        }
        const staffMember = staff.find(s => s.id === salaryStaff);
        if (!staffMember) return;
        
        const newSalary: Salary = {
            id: Date.now(),
            staffId: salaryStaff,
            month: salaryMonth,
            amount: staffMember.salary,
            status: salaryStatus,
        };
        setSalaries(prev => [...prev, newSalary]);
        alert('Salary recorded successfully.');
    };

    return (
        <div>
            <div className="mb-4 text-right">
                <Button onClick={openModalForNew}><i className="bi bi-plus-circle"></i> Add New Staff Member</Button>
            </div>
            
            <TableContainer title="Staff List" search={
                 <div className="relative w-64">
                    <i className="bi bi-search absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"></i>
                    <Input placeholder="Search staff..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="pl-9" />
                </div>
            }>
                <TableHead headers={['ID', 'Name', 'Designation', 'Contact', 'Salary (PKR)', 'Joining Date', 'Actions']} />
                <tbody>
                    {filteredStaff.map(s => (
                        <tr key={s.id} className="bg-white border-b hover:bg-gray-50">
                            <td className="px-6 py-4 font-bold text-gray-900">{s.id}</td>
                            <td className="px-6 py-4">{s.name}</td>
                            <td className="px-6 py-4">{s.designation}</td>
                            <td className="px-6 py-4">{s.contact}</td>
                            <td className="px-6 py-4">₨{s.salary.toFixed(2)}</td>
                            <td className="px-6 py-4">{s.joiningDate}</td>
                            <td className="px-6 py-4">
                                <ActionButtons onEdit={() => openModalForEdit(s)} onDelete={() => handleDelete(s.id)} />
                            </td>
                        </tr>
                    ))}
                </tbody>
            </TableContainer>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                 <FormSection title="Staff Attendance Tracking">
                    <div className="mb-4">
                        <label className="block text-sm font-medium text-gray-700 mb-1">Select Date</label>
                        <Input type="date" value={attendanceDate} onChange={e => setAttendanceDate(e.target.value)} />
                    </div>
                     <div className="max-h-96 overflow-y-auto">
                        <table className="w-full text-sm">
                             <thead className="sticky top-0 bg-gray-50">
                                <tr>
                                    <th className="p-2 text-left">Staff Name</th>
                                    <th className="p-2 text-left">Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {staff.map(s => {
                                    const currentAttendance = attendance.find(a => a.staffId === s.id && a.date === attendanceDate);
                                    return (
                                        <tr key={s.id} className="border-b">
                                            <td className="p-2">{s.name}</td>
                                            <td className="p-2">
                                                <Select value={currentAttendance?.status || 'Absent'} onChange={e => handleAttendanceChange(s.id, e.target.value as AttendanceStatus)}>
                                                    <option value="Present">Present</option>
                                                    <option value="Absent">Absent</option>
                                                    <option value="Leave">On Leave</option>
                                                </Select>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </FormSection>

                <FormSection title="Salary Management">
                    <div className="space-y-4">
                         <div>
                            <label className="block text-sm font-medium text-gray-700">Select Staff</label>
                            <Select value={salaryStaff} onChange={e => setSalaryStaff(e.target.value)}>
                                <option value="">Select Staff Member</option>
                                {staff.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                            </Select>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                             <div>
                                <label className="block text-sm font-medium text-gray-700">Month</label>
                                <Input type="month" value={salaryMonth} onChange={e => setSalaryMonth(e.target.value)} />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Payment Status</label>
                                <Select value={salaryStatus} onChange={e => setSalaryStatus(e.target.value as PaymentStatus)}>
                                    <option value="Paid">Paid</option>
                                    <option value="Unpaid">Unpaid</option>
                                </Select>
                            </div>
                        </div>
                        <Button onClick={handleRecordSalary} className="w-full"><i className="bi bi-check-circle"></i> Record Salary</Button>
                    </div>
                     <h5 className="text-lg font-bold mt-6 mb-2">Salary History</h5>
                     <div className="max-h-60 overflow-y-auto">
                        <table className="w-full text-sm">
                            <thead className="sticky top-0 bg-gray-50">
                                <tr>
                                    <th className="p-2 text-left">Staff</th>
                                    <th className="p-2 text-left">Month</th>
                                    <th className="p-2 text-left">Status</th>
                                    <th className="p-2 text-left">Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {salaries.map(sal => (
                                    <tr key={sal.id} className="border-b">
                                        <td className="p-2">{staff.find(s=>s.id === sal.staffId)?.name || 'N/A'}</td>
                                        <td className="p-2">{sal.month}</td>
                                        <td className="p-2">{sal.status}</td>
                                        <td className="p-2">
                                            <Button className="!p-1 !text-xs" onClick={() => setViewingSalary(sal)}>View Slip</Button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </FormSection>
            </div>
            
            {isModalOpen && <StaffFormModal staffMember={editingStaff} onClose={() => setIsModalOpen(false)} />}
            {viewingSalary && <SalarySlipModal salary={viewingSalary} onClose={() => setViewingSalary(null)} />}
        </div>
    );
};


// --- BILLING & REPORTS ---
const BillingStatCard = ({ title, value, icon, colorClass }: { title: string, value: string, icon: string, colorClass: string }) => (
    <div className={`bg-white rounded-xl p-5 shadow-lg flex items-center gap-4 border-l-4 ${colorClass}`}>
        <div className={`text-3xl p-3 rounded-full bg-opacity-20 ${colorClass.replace('border', 'bg').replace('-500', '')}`}>
            <i className={icon}></i>
        </div>
        <div>
            <h6 className="text-gray-500 font-semibold">{title}</h6>
            <h3 className="text-2xl font-bold text-gray-800">{value}</h3>
        </div>
    </div>
);

const Billing = () => {
    const { operations, patients, otSettings } = useAppContext();
    const [selectedDate, setSelectedDate] = useState(getTodayDate());

    const dailyOps = useMemo(() => {
        return operations.filter(op => op.date === selectedDate);
    }, [operations, selectedDate]);

    const dailyStats = useMemo(() => {
        const totalClinicRevenue = dailyOps.reduce((sum, op) => sum + op.otFees + op.roomFees, 0);
        const totalDoctorFees = dailyOps.reduce((sum, op) => sum + op.doctorFee, 0);
        return {
            totalClinicRevenue,
            totalDoctorFees,
            netEarning: totalClinicRevenue - totalDoctorFees,
            totalOperations: dailyOps.length,
        };
    }, [dailyOps]);

    const handlePrintReport = () => {
        const content = document.getElementById('billing-table-content');
        printReport(otSettings, `Billing Report for ${selectedDate}`, content);
    };

    const handleDownloadPdf = () => {
        const headers = [['Patient', 'OT Fees', 'Room Fees', 'Doctor Fee', 'Total', 'Status']];
        const body = dailyOps.map(op => {
            const patient = patients.find(p => p.id === op.patientId);
            const total = op.otFees + op.roomFees + op.doctorFee;
            return [
                patient?.name || 'N/A',
                `Rs ${op.otFees.toFixed(2)}`,
                `Rs ${op.roomFees.toFixed(2)}`,
                `Rs ${op.doctorFee.toFixed(2)}`,
                `Rs ${total.toFixed(2)}`,
                op.status,
            ];
        });
        generatePdf(otSettings, `Billing Report for ${selectedDate}`, headers, body, `Billing_Report_${selectedDate}.pdf`);
    };

    return (
        <div>
            <FormSection title="Daily Financial Snapshot">
                <div className="flex justify-between items-end flex-wrap gap-4">
                    <div className="max-w-xs">
                        <label className="block text-sm font-medium text-gray-700 mb-1">Select Date</label>
                        <Input type="date" value={selectedDate} onChange={e => setSelectedDate(e.target.value)} />
                    </div>
                    <div className="flex gap-2">
                        <Button variant="secondary" onClick={handlePrintReport} disabled={dailyOps.length === 0}>
                            <i className="bi bi-printer"></i> Print Report
                        </Button>
                        <Button variant="secondary" onClick={handleDownloadPdf} disabled={dailyOps.length === 0}>
                            <i className="bi bi-file-earmark-pdf"></i> Download PDF
                        </Button>
                    </div>
                </div>
            </FormSection>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 mb-6">
                <BillingStatCard title="Total Clinic Revenue" value={`₨${dailyStats.totalClinicRevenue.toLocaleString()}`} icon="bi-cash-coin" colorClass="border-green-500" />
                <BillingStatCard title="Doctor Fees (Payable)" value={`₨${dailyStats.totalDoctorFees.toLocaleString()}`} icon="bi-person-badge" colorClass="border-orange-500" />
                <BillingStatCard title="Net Clinic Earning" value={`₨${dailyStats.netEarning.toLocaleString()}`} icon="bi-graph-up-arrow" colorClass="border-blue-500" />
                <BillingStatCard title="Total Operations" value={`${dailyStats.totalOperations}`} icon="bi-calendar2-heart" colorClass="border-purple-500" />
            </div>
            <div id="billing-table-content">
                <TableContainer title={`Billing Records for ${selectedDate}`}>
                    <TableHead headers={['Patient', 'OT Fees', 'Room Fees', 'Doctor Fee', 'Total', 'Status']} />
                    <tbody>
                        {dailyOps.length > 0 ? dailyOps.map(op => {
                            const patient = patients.find(p => p.id === op.patientId);
                            const total = op.otFees + op.roomFees + op.doctorFee;
                            return (
                                 <tr key={op.id} className="bg-white border-b hover:bg-gray-50">
                                    <td className="px-6 py-4 font-medium text-gray-900">{patient?.name || 'N/A'}</td>
                                    <td className="px-6 py-4">₨{op.otFees.toFixed(2)}</td>
                                    <td className="px-6 py-4">₨{op.roomFees.toFixed(2)}</td>
                                    <td className="px-6 py-4">₨{op.doctorFee.toFixed(2)}</td>
                                    <td className="px-6 py-4 font-semibold">₨{total.toFixed(2)}</td>
                                    <td className="px-6 py-4">
                                        {op.status === 'Paid'
                                            ? <span className="px-2 py-1 font-semibold leading-tight text-green-700 bg-green-100 rounded-full">{op.status}</span> 
                                            : <span className="px-2 py-1 font-semibold leading-tight text-yellow-700 bg-yellow-100 rounded-full">{op.status}</span>
                                        }
                                    </td>
                                </tr>
                            )
                        }) : (
                            <tr>
                                <td colSpan={6} className="text-center py-10 text-gray-500">No billing records for this date.</td>
                            </tr>
                        )}
                    </tbody>
                </TableContainer>
            </div>
        </div>
    );
};

const Reports = () => {
    const { operations, patients, doctors, otSettings } = useAppContext();
    const [reportType, setReportType] = useState<'daily' | 'monthly'>('daily');
    const [dailyDate, setDailyDate] = useState(getTodayDate());
    const [monthlyMonth, setMonthlyMonth] = useState(getTodayMonth());
    const [reportData, setReportData] = useState<Operation[]>([]);
    const [generated, setGenerated] = useState(false);

    const handleGenerateReport = () => {
        let data: Operation[];
        if (reportType === 'daily') {
            data = operations.filter(op => op.date === dailyDate);
        } else {
            data = operations.filter(op => op.date.startsWith(monthlyMonth));
        }
        setReportData(data);
        setGenerated(true);
    };

    const getReportTitle = () => {
        if (!generated) return "Report";
        return reportType === 'daily' 
            ? `Operations Report for ${dailyDate}`
            : `Operations Report for ${new Date(monthlyMonth + '-02').toLocaleString('default', { month: 'long', year: 'numeric' })}`;
    };

    const handlePrintReport = () => {
        const content = document.getElementById('reports-table-content');
        printReport(otSettings, getReportTitle(), content);
    };
    
    const handleDownloadPdf = () => {
        const headers = [['Date', 'Patient', 'Operation', 'Doctor', 'Total Fees', 'Status']];
        const body = reportData.map(op => {
            const patient = patients.find(p => p.id === op.patientId);
            const doctor = doctors.find(d => d.id === op.doctorId);
            const total = op.otFees + op.roomFees + op.doctorFee;
            return [
                op.date,
                patient?.name || 'N/A',
                op.type,
                doctor?.name || 'N/A',
                `Rs ${total.toFixed(2)}`,
                op.status
            ];
        });
        const filename = `Operations_Report_${reportType === 'daily' ? dailyDate : monthlyMonth}.pdf`;
        generatePdf(otSettings, getReportTitle(), headers, body, filename);
    };
    
    return (
        <div>
            <FormSection title="Generate Operations Report">
                <div className="flex items-end gap-4 flex-wrap">
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Report Type</label>
                        <Select value={reportType} onChange={e => setReportType(e.target.value as 'daily' | 'monthly')}>
                            <option value="daily">Daily</option>
                            <option value="monthly">Monthly</option>
                        </Select>
                    </div>
                    {reportType === 'daily' ? (
                        <div>
                            <label className="block text-sm font-medium text-gray-700">Select Date</label>
                            <Input type="date" value={dailyDate} onChange={e => setDailyDate(e.target.value)} />
                        </div>
                    ) : (
                         <div>
                            <label className="block text-sm font-medium text-gray-700">Select Month</label>
                            <Input type="month" value={monthlyMonth} onChange={e => setMonthlyMonth(e.target.value)} />
                        </div>
                    )}
                    <Button onClick={handleGenerateReport}><i className="bi bi-gear-fill"></i> Generate Report</Button>
                </div>
            </FormSection>

            {generated && (
                <div id="reports-table-content">
                    <TableContainer 
                        title={getReportTitle()}
                        actions={
                            <div className="flex gap-2">
                                <Button variant="secondary" onClick={handlePrintReport} disabled={reportData.length === 0}>
                                    <i className="bi bi-printer"></i> Print
                                </Button>
                                <Button variant="secondary" onClick={handleDownloadPdf} disabled={reportData.length === 0}>
                                    <i className="bi bi-file-earmark-pdf"></i> PDF
                                </Button>
                            </div>
                        }
                    >
                        <TableHead headers={['Date', 'Patient', 'Operation Type', 'Doctor', 'Total Fees', 'Status']} />
                        <tbody>
                            {reportData.length > 0 ? reportData.map(op => {
                                const patient = patients.find(p => p.id === op.patientId);
                                const doctor = doctors.find(d => d.id === op.doctorId);
                                const total = op.otFees + op.roomFees + op.doctorFee;
                                return (
                                    <tr key={op.id} className="bg-white border-b hover:bg-gray-50">
                                        <td className="px-6 py-4">{op.date}</td>
                                        <td className="px-6 py-4 font-medium text-gray-900">{patient?.name || 'N/A'}</td>
                                        <td className="px-6 py-4">{op.type}</td>
                                        <td className="px-6 py-4">{doctor?.name || 'N/A'}</td>
                                        <td className="px-6 py-4 font-semibold">₨{total.toFixed(2)}</td>
                                        <td className="px-6 py-4">
                                            {op.status === 'Paid'
                                                ? <span className="px-2 py-1 font-semibold leading-tight text-green-700 bg-green-100 rounded-full">{op.status}</span> 
                                                : <span className="px-2 py-1 font-semibold leading-tight text-yellow-700 bg-yellow-100 rounded-full">{op.status}</span>
                                            }
                                        </td>
                                    </tr>
                                );
                            }) : (
                                <tr>
                                    <td colSpan={6} className="text-center py-10 text-gray-500">No operations found for the selected period.</td>
                                </tr>
                            )}
                        </tbody>
                    </TableContainer>
                </div>
            )}
        </div>
    );
};

// --- SETTINGS & USERS ---
const Settings = () => {
    const { 
        otSettings, setOtSettings, patients, setPatients, doctors, setDoctors,
        rooms, setRooms, operations, setOperations, users, setUsers, staff, setStaff,
        attendance, setAttendance, salaries, setSalaries, currentUser,
        lastBackupDate, setLastBackupDate
    } = useAppContext();

    const [formData, setFormData] = useState(otSettings);
    const [securityData, setSecurityData] = useState({
        currentPassword: '',
        newEmail: currentUser?.email || '',
        newPassword: '',
        confirmPassword: ''
    });
    const restoreInputRef = useRef<HTMLInputElement>(null);

    const handleProfileChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
    };

    const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const reader = new FileReader();
            reader.onload = (event) => {
                setFormData(prev => ({ ...prev, logo: event.target?.result as string }));
            };
            reader.readAsDataURL(e.target.files[0]);
        }
    };
    
    const handleProfileSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setOtSettings(formData);
        alert('OT Profile settings updated successfully!');
    };

    const handleSecurityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setSecurityData(prev => ({...prev, [e.target.name]: e.target.value }));
    };

    const handleSecuritySubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!currentUser) return;
        
        if (currentUser.password !== securityData.currentPassword) {
            alert('Error: Current password does not match.');
            return;
        }
        if (securityData.newPassword && securityData.newPassword.length < 6) {
             alert('Error: New password must be at least 6 characters long.');
            return;
        }
        if (securityData.newPassword !== securityData.confirmPassword) {
            alert('Error: New passwords do not match.');
            return;
        }

        setUsers(prevUsers => prevUsers.map(user => {
            if (user.id === currentUser.id) {
                return {
                    ...user,
                    email: securityData.newEmail,
                    password: securityData.newPassword ? securityData.newPassword : user.password
                }
            }
            return user;
        }));

        alert('Security settings updated successfully! Please log in again if you changed your password.');
        setSecurityData({ currentPassword: '', newEmail: securityData.newEmail, newPassword: '', confirmPassword: ''});
    };
    
    const handleBackup = () => {
        const backupData = {
            otSettings, patients, doctors, rooms, operations, users, staff, attendance, salaries,
        };
        const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        a.href = url;
        a.download = `OTBackup_${timestamp}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        const newBackupDate = new Date().toISOString();
        setLastBackupDate(newBackupDate);
        alert(`Backup created successfully! Last backup: ${new Date(newBackupDate).toLocaleString()}`);
    };

    const handleRestore = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const text = e.target?.result;
                if (typeof text !== 'string') throw new Error("File could not be read");
                const restoredData = JSON.parse(text);

                if (window.confirm("Are you sure you want to restore this backup? This will overwrite all current data.")) {
                    setOtSettings(restoredData.otSettings || otSettings);
                    setPatients(restoredData.patients || []);
                    setDoctors(restoredData.doctors || []);
                    setRooms(restoredData.rooms || []);
                    setOperations(restoredData.operations || []);
                    setUsers(restoredData.users || []);
                    setStaff(restoredData.staff || []);
                    setAttendance(restoredData.attendance || []);
                    setSalaries(restoredData.salaries || []);
                    
                    const newBackupDate = new Date().toISOString();
                    setLastBackupDate(newBackupDate);

                    alert("Data restored successfully!");
                }
            } catch (error) {
                console.error("Failed to parse backup file:", error);
                alert("Error: The selected file is not a valid backup file.");
            }
        };
        reader.readAsText(file);
        event.target.value = '';
    };

    return (
        <div>
            <FormSection title="OT Profile Settings">
                 <form onSubmit={handleProfileSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700">OT Name</label>
                            <Input name="name" value={formData.name} onChange={handleProfileChange} required />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700">OT Registration Number</label>
                            <Input name="registrationNumber" value={formData.registrationNumber} onChange={handleProfileChange} required />
                        </div>
                    </div>
                     <div>
                        <label className="block text-sm font-medium text-gray-700">Address</label>
                        <Textarea name="address" value={formData.address} onChange={handleProfileChange} required rows={2} />
                    </div>
                     <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700">Phone Number</label>
                            <Input type="tel" name="phone" value={formData.phone} onChange={handleProfileChange} required />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700">Mobile Number</label>
                            <Input type="tel" name="mobile" value={formData.mobile} onChange={handleProfileChange} required />
                        </div>
                    </div>
                     <div>
                        <label className="block text-sm font-medium text-gray-700">OT Logo</label>
                        <Input type="file" accept="image/*" onChange={handleLogoChange} />
                        {formData.logo && <img src={formData.logo} alt="Logo Preview" className="mt-4 max-h-24" />}
                    </div>
                    <div className="text-right">
                        <Button type="submit">Save Profile Changes</Button>
                    </div>
                </form>
            </FormSection>

            {currentUser?.role === 'admin' && (
                <>
                    <FormSection title="Security Settings">
                        <form onSubmit={handleSecuritySubmit} className="space-y-4 max-w-lg mx-auto">
                            <p className="text-sm text-gray-600">As an administrator, you can change your login credentials here.</p>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Current Password</label>
                                <Input type="password" name="currentPassword" value={securityData.currentPassword} onChange={handleSecurityChange} required />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">New Login Email</label>
                                <Input type="email" name="newEmail" value={securityData.newEmail} onChange={handleSecurityChange} required />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">New Password (leave blank to keep current)</label>
                                <Input type="password" name="newPassword" value={securityData.newPassword} onChange={handleSecurityChange} />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Confirm New Password</label>
                                <Input type="password" name="confirmPassword" value={securityData.confirmPassword} onChange={handleSecurityChange} />
                            </div>
                            <div className="text-right">
                                <Button type="submit">Update Security Info</Button>
                            </div>
                        </form>
                    </FormSection>
                    
                    <FormSection title="Backup & Restore">
                        <p className="text-sm text-gray-600 mb-4">
                            Download a backup of all application data. You can restore this data at any time.
                            <br />
                            Last backup taken: <span className="font-semibold">{lastBackupDate ? new Date(lastBackupDate).toLocaleString() : 'Never'}</span>
                        </p>
                        <div className="flex gap-4">
                            <Button onClick={handleBackup} variant="primary">
                                <i className="bi bi-download"></i> Backup Data
                            </Button>
                            <Button onClick={() => restoreInputRef.current?.click()} variant="secondary">
                                <i className="bi bi-upload"></i> Restore Data
                            </Button>
                            <input
                                type="file"
                                ref={restoreInputRef}
                                onChange={handleRestore}
                                className="hidden"
                                accept="application/json"
                            />
                        </div>
                    </FormSection>
                </>
            )}
        </div>
    );
};

const UserFormModal = ({ user, onClose }: { user: User | null, onClose: () => void }) => {
    const { users, setUsers } = useAppContext();
    const [formData, setFormData] = useState({
        name: user?.name || '',
        email: user?.email || '',
        role: user?.role || '',
        password: '',
    });

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        setFormData(prev => ({...prev, [e.target.name]: e.target.value }));
    }

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!formData.name || !formData.email || !formData.role) {
            alert('Please fill all required fields.');
            return;
        }
        if (!user && !formData.password) {
            alert('Password is required for new users.');
            return;
        }

        if (user) {
            setUsers(prev => prev.map(u => u.id === user.id ? { ...u, name: formData.name, email: formData.email, role: formData.role as User['role'] } : u));
        } else {
            const newUser: User = {
                id: Date.now(),
                name: formData.name,
                email: formData.email,
                role: formData.role as User['role'],
                password: formData.password,
            };
            setUsers(prev => [...prev, newUser]);
        }
        onClose();
    };
    
    return (
        <Modal isOpen={true} onClose={onClose} title={user ? 'Edit User' : 'Add New User'}>
            <form onSubmit={handleSubmit} className="space-y-4">
                 <div>
                    <label className="block text-sm font-medium text-gray-700">Full Name</label>
                    <Input name="name" value={formData.name} onChange={handleChange} required />
                </div>
                 <div>
                    <label className="block text-sm font-medium text-gray-700">Email (Login ID)</label>
                    <Input type="email" name="email" value={formData.email} onChange={handleChange} required />
                </div>
                 <div>
                    <label className="block text-sm font-medium text-gray-700">Role</label>
                    <Select name="role" value={formData.role} onChange={handleChange} required>
                        <option value="">Select Role</option>
                        <option value="admin">Admin</option>
                        <option value="receptionist">Receptionist</option>
                        <option value="accountant">Accountant</option>
                    </Select>
                </div>
                {!user && (
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Password</label>
                        <Input type="password" name="password" value={formData.password} onChange={handleChange} required />
                    </div>
                )}
                 <div className="mt-6 flex justify-end gap-3">
                    <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
                    <Button type="submit" variant="primary">{user ? 'Update User' : 'Add User'}</Button>
                </div>
            </form>
        </Modal>
    );
};

const UserManagement = () => {
    const { users, setUsers, currentUser } = useAppContext();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingUser, setEditingUser] = useState<User | null>(null);

    const openModalForNew = () => {
        setEditingUser(null);
        setIsModalOpen(true);
    };

    const openModalForEdit = (user: User) => {
        setEditingUser(user);
        setIsModalOpen(true);
    };

    const handleDelete = (id: number) => {
        if (id === currentUser?.id) {
            alert("You cannot delete your own account.");
            return;
        }
        if (id === 1) { // Assuming default admin ID is 1
            alert("The default admin account cannot be deleted.");
            return;
        }
        if (window.confirm('Are you sure you want to delete this user?')) {
            setUsers(prev => prev.filter(u => u.id !== id));
        }
    };

    return (
        <div>
            <div className="mb-4 text-right">
                <Button onClick={openModalForNew}><i className="bi bi-plus-circle"></i> Add New User</Button>
            </div>
            <TableContainer title="User Accounts">
                <TableHead headers={['ID', 'Name', 'Email', 'Role', 'Actions']} />
                <tbody>
                    {users.map(u => (
                        <tr key={u.id} className="bg-white border-b hover:bg-gray-50">
                            <td className="px-6 py-4">{u.id}</td>
                            <td className="px-6 py-4 font-medium text-gray-900">{u.name}</td>
                            <td className="px-6 py-4">{u.email}</td>
                            <td className="px-6 py-4 capitalize">{u.role}</td>
                            <td className="px-6 py-4">
                                <ActionButtons onEdit={() => openModalForEdit(u)} onDelete={() => handleDelete(u.id)} />
                            </td>
                        </tr>
                    ))}
                </tbody>
            </TableContainer>
            {isModalOpen && <UserFormModal user={editingUser} onClose={() => setIsModalOpen(false)} />}
        </div>
    );
};


// --- MAIN APP COMPONENT ---
const App = () => {
    // --- STATE MANAGEMENT ---
    const [otSettings, setOtSettings] = useLocalStorage<OTSettings>('otSettings', {
        name: 'Al-Rehman Surgical Services Center',
        registrationNumber: 'HCCR592022',
        address: 'Hospital Road (Opp. LRH Gyne Block), Emergency Gate, Peshawar City',
        phone: '091-2592567',
        mobile: '0334-9131510',
        logo: null
    });
    const [patients, setPatients] = useLocalStorage<Patient[]>('patients', []);
    const [doctors, setDoctors] = useLocalStorage<Doctor[]>('doctors', []);
    const [rooms, setRooms] = useLocalStorage<Room[]>('rooms', []);
    const [operations, setOperations] = useLocalStorage<Operation[]>('operations', []);
    const [users, setUsers] = useLocalStorage<User[]>('users', [{id: 1, name: 'Admin User', email: 'admin@clinic.com', role: 'admin', password: 'admin' }]);
    const [staff, setStaff] = useLocalStorage<Staff[]>('staff', []);
    const [attendance, setAttendance] = useLocalStorage<Attendance[]>('attendance', []);
    const [salaries, setSalaries] = useLocalStorage<Salary[]>('salaries', []);
    const [activePage, setActivePage] = useState<Page>('dashboard');
    const [currentUser, setCurrentUser] = useSessionStorage<User | null>('currentUser', null);
    const [lastBackupDate, setLastBackupDate] = useLocalStorage<string | null>('lastBackupDate', null);


    const contextValue = useMemo(() => ({
        otSettings, setOtSettings,
        patients, setPatients,
        doctors, setDoctors,
        rooms, setRooms,
        operations, setOperations,
        users, setUsers,
        staff, setStaff,
        attendance, setAttendance,
        salaries, setSalaries,
        activePage, setActivePage,
        currentUser, setCurrentUser,
        lastBackupDate, setLastBackupDate
    }), [
        otSettings, setOtSettings,
        patients, setPatients,
        doctors, setDoctors,
        rooms, setRooms,
        operations, setOperations,
        users, setUsers,
        staff, setStaff,
        attendance, setAttendance,
        salaries, setSalaries,
        activePage, setActivePage,
        currentUser, setCurrentUser,
        lastBackupDate, setLastBackupDate
    ]);
    
    const pageComponents: Record<Page, React.ComponentType> = {
        dashboard: Dashboard,
        patients: PatientManagement,
        doctors: DoctorManagement,
        rooms: RoomManagement,
        operations: OperationManagement,
        staff: StaffManagement,
        billing: Billing,
        reports: Reports,
        settings: Settings,
        users: UserManagement
    };

    const ActivePageComponent = pageComponents[activePage];

    return (
        <AppContext.Provider value={contextValue}>
            {!currentUser ? (
                <LoginPage />
            ) : (
                <div className="flex bg-gray-100 min-h-screen">
                    <InactivityDetector />
                    <Sidebar />
                    <main className="flex-1 ml-20 lg:ml-64 p-6 transition-all duration-300">
                        <Header />
                        <ActivePageComponent />
                    </main>
                </div>
            )}
        </AppContext.Provider>
    );
};

export default App;