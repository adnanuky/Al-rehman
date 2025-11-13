import type { Dispatch, SetStateAction } from 'react';

export interface OTSettings {
  name: string;
  registrationNumber: string;
  address: string;
  phone: string;
  mobile: string;
  logo: string | null;
}

export interface Patient {
  id: number;
  admissionNo: string;
  name: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other' | '';
  cnic: string;
  phone: string;
  diagnosis: string;
  address: string;
  referredDoctorId: number | null;
  createdAt: string;
}

export interface Doctor {
  id: number;
  name: string;
  specialization: string;
  contact: string;
  operationFee: number;
}

export interface Room {
  id: number;
  roomNo: string;
  type: 'General' | 'Private' | 'ICU' | '';
  dailyCharges: number;
  available: boolean;
}

export type PaymentStatus = 'Paid' | 'Pending';

export interface Operation {
  id: number;
  patientId: number | null;
  doctorId: number | null;
  roomId: number | null;
  type: string;
  notes: string;
  date: string;
  otFees: number;
  roomFees: number;
  doctorFee: number;
  status: PaymentStatus;
}

export interface User {
  id: number;
  name: string;
  email: string;
  role: 'admin' | 'receptionist' | 'accountant' | '';
  password?: string; // Should not be stored in localStorage in a real app
}

export interface Staff {
  id: string;
  name: string;
  designation: string;
  dutyTiming: string;
  contact: string;
  cnic: string;
  address: string;
  joiningDate: string;
  salary: number;
  remarks: string;
}

export type AttendanceStatus = 'Present' | 'Absent' | 'Leave';

export interface Attendance {
  staffId: string;
  date: string;
  status: AttendanceStatus;
}

export interface Salary {
  id: number;
  staffId: string;
  month: string;
  amount: number;
  status: PaymentStatus;
}

export type Page = 
  | 'dashboard'
  | 'patients'
  | 'doctors'
  | 'rooms'
  | 'operations'
  | 'staff'
  | 'billing'
  | 'reports'
  | 'settings'
  | 'users';

export interface AppContextType {
  otSettings: OTSettings;
  setOtSettings: Dispatch<SetStateAction<OTSettings>>;
  patients: Patient[];
  setPatients: Dispatch<SetStateAction<Patient[]>>;
  doctors: Doctor[];
  setDoctors: Dispatch<SetStateAction<Doctor[]>>;
  rooms: Room[];
  setRooms: Dispatch<SetStateAction<Room[]>>;
  operations: Operation[];
  setOperations: Dispatch<SetStateAction<Operation[]>>;
  users: User[];
  setUsers: Dispatch<SetStateAction<User[]>>;
  staff: Staff[];
  setStaff: Dispatch<SetStateAction<Staff[]>>;
  attendance: Attendance[];
  setAttendance: Dispatch<SetStateAction<Attendance[]>>;
  salaries: Salary[];
  setSalaries: Dispatch<SetStateAction<Salary[]>>;
  activePage: Page;
  setActivePage: Dispatch<SetStateAction<Page>>;
  currentUser: User | null;
  setCurrentUser: Dispatch<SetStateAction<User | null>>;
  lastBackupDate: string | null;
  setLastBackupDate: Dispatch<SetStateAction<string | null>>;
}