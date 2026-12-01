import React, { createContext, useContext, useState, useEffect } from 'react';
import { googleAuthService } from '../services/googleAuth';
import { apiUrl } from '../config/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('globalhealth_auth');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const getRegisteredUsers = () => {
    try {
      const saved = localStorage.getItem('globalhealth_registered_users');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  };

  const register = async (name, email, password, role = 'user') => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanPass = password.trim();
    const cleanName = name.trim();

    if (!cleanName || !cleanEmail || !cleanPass) {
      return { success: false, error: 'All fields are required.' };
    }

    if (cleanPass.length < 6) {
      return { success: false, error: 'Password must be at least 6 characters.' };
    }

    const existingUsers = getRegisteredUsers();
    if (
      cleanEmail === 'admin@gmail.com' ||
      cleanEmail === 'user@gmail.com' ||
      existingUsers.some(u => u.email === cleanEmail)
    ) {
      return { success: false, error: 'An account with this email already exists.' };
    }

    // Try backend registration first
    try {
      const res = await fetch(apiUrl('/api/auth/register'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: cleanName, email: cleanEmail, password: cleanPass }),
      });
      if (res.status !== 404) {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.success) {
          return { success: false, error: data?.error || 'Registration failed.' };
        }
        const authUser = data.user;
        if (data.token) {
          sessionStorage.setItem('globalhealth_auth_token', data.token);
        }
        setUser(authUser);
        localStorage.setItem('globalhealth_auth', JSON.stringify(authUser));
        return {
          success: true,
          redirect: authUser.role === 'admin' ? '/admin/dashboard' : '/user/dashboard',
          user: authUser,
        };
      }
    } catch {
      // Fallback to localStorage if backend is offline
    }

    const newUser = {
      name: cleanName,
      email: cleanEmail,
      password: cleanPass,
      role: role || 'user',
      createdAt: new Date().toISOString()
    };

    const updatedUsers = [...existingUsers, newUser];
    localStorage.setItem('globalhealth_registered_users', JSON.stringify(updatedUsers));

    const authUser = {
      email: newUser.email,
      name: newUser.name,
      role: newUser.role
    };

    setUser(authUser);
    localStorage.setItem('globalhealth_auth', JSON.stringify(authUser));

    return {
      success: true,
      redirect: authUser.role === 'admin' ? '/admin/dashboard' : '/user/dashboard',
      user: authUser
    };
  };

  const login = async (email, password, role) => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanPass = password.trim();

    // 1. Authenticate against Backend DB (app_users)
    try {
      const res = await fetch(apiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password: cleanPass, role }),
      });
      if (res.status !== 404) {
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.success && data.user) {
          const authUser = data.user;
          if (data.token) {
            sessionStorage.setItem('globalhealth_auth_token', data.token);
          }
          setUser(authUser);
          localStorage.setItem('globalhealth_auth', JSON.stringify(authUser));
          return {
            success: true,
            redirect: authUser.role === 'admin' ? '/admin/dashboard' : '/user/dashboard',
          };
        }
        return { success: false, error: data?.error || 'Invalid credentials.' };
      }
    } catch {
      // Fallback to localStorage only if backend is unreachable
    }

    // 2. Check Custom Registered Users (offline fallback)
    const registeredUsers = getRegisteredUsers();
    const match = registeredUsers.find(
      u => u.email === cleanEmail && u.password === cleanPass
    );

    if (match) {
      const authUser = { email: match.email, name: match.name, role: match.role };
      setUser(authUser);
      localStorage.setItem('globalhealth_auth', JSON.stringify(authUser));
      return {
        success: true,
        redirect: authUser.role === 'admin' ? '/admin/dashboard' : '/user/dashboard'
      };
    }

    // 3. Invalid
    if (role === 'admin') {
      return { success: false, error: 'Invalid admin credentials. Use admin@gmail.com and 12345678.' };
    }
    return { success: false, error: 'Invalid credentials. Please check your email and password or register a new account.' };
  };

  const loginWithGoogle = async () => {
    try {
      const res = await googleAuthService.signInWithGoogle();
      if (res && res.success && res.user) {
        setUser(res.user);
        localStorage.setItem('globalhealth_auth', JSON.stringify(res.user));
        return { success: true, redirect: '/user/dashboard', user: res.user };
      }
      return { success: false, error: 'Google sign-in was not completed.' };
    } catch (err) {
      return { success: false, error: err.message || 'Google sign-in error.' };
    }
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('globalhealth_auth');
    sessionStorage.removeItem('globalhealth_auth_token');
  };

  return (
    <AuthContext.Provider value={{ user, login, loginWithGoogle, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
