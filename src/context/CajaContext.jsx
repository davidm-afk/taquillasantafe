import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { db } from '../config/firebase';
import { doc, setDoc, getDoc, onSnapshot, arrayUnion } from 'firebase/firestore';
import { esperarEscritura } from '../utils/conexion';
import { useAuth } from './AuthContext';
import { esPersonal } from '../data/usuarios';

const CajaContext = createContext();

const getTodayStr = () => {
  const tzOffset = (new Date()).getTimezoneOffset() * 60000;
  return (new Date(Date.now() - tzOffset)).toISOString().split('T')[0];
};

export const CajaProvider = ({ children }) => {
  // cajas: { Taquilla: { abierta: true }, Cafeteria: null, Eventos: null }
  const [cajasData, setCajasData] = useState({
    Taquilla: null,
    Cafeteria: null,
    Eventos: null,
  });

  // Día actual; se revisa cada minuto para que, si la app queda abierta pasada la
  // medianoche, las cajas mostradas sean las del día nuevo y no las de ayer.
  const [today, setToday] = useState(getTodayStr);
  const { user } = useAuth();
  const conSesion = esPersonal(user);
  const quienUid = user?.uid;
  const quienNombre = user?.nombre;
  useEffect(() => {
    const timer = setInterval(() => setToday(getTodayStr()), 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  // Escucha en tiempo real las 3 cajas del día de hoy
  useEffect(() => {
    if (!conSesion) return undefined;
    const roles = ['Taquilla', 'Cafeteria', 'Eventos'];

    const unsubs = roles.map((rol) => {
      const ref = doc(db, 'cajas', `${rol}_${today}`);
      return onSnapshot(ref, (snap) => {
        setCajasData((prev) => ({
          ...prev,
          [rol]: snap.exists() ? snap.data() : null,
        }));
      });
    });

    return () => unsubs.forEach((u) => u());
  }, [today, conSesion]);

  const abrirCaja = useCallback(async (rol) => {
    const today = getTodayStr();
    const ref = doc(db, 'cajas', `${rol}_${today}`);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      // Reabrir: antes se reescribía el documento completo y se borraba el resumen del cierre.
      // Ahora solo se marca abierta y se anota la hora de reapertura.
      await setDoc(ref, {
        abierta: true,
        reaperturas: arrayUnion(Date.now()),
        reabiertaPor: arrayUnion({ en: Date.now(), por: quienNombre || '', uid: quienUid || '' }),
      }, { merge: true });
    } else {
      await setDoc(ref, {
        rol,
        fecha: today,
        apertura: Date.now(),
        abierta: true,
        abiertaPor: quienNombre || '',
        abiertaPorUid: quienUid || '',
      });
    }
  }, [quienUid, quienNombre]);
  const cerrarCaja = useCallback(async (rol, resumenCierre) => {
    const today = getTodayStr();
    const ref = doc(db, 'cajas', `${rol}_${today}`);
    const cierre = Date.now();
    await esperarEscritura(setDoc(ref, {
      cierre,
      abierta: false,
      resumenCierre,
      // Historial: si la caja se reabre y se vuelve a cerrar, ningún cierre se pierde.
      cierres: arrayUnion({ cierre, ...resumenCierre, cerradaPor: quienNombre || '', cerradaPorUid: quienUid || '' }),
      cerradaPor: quienNombre || '',
      cerradaPorUid: quienUid || '',
    }, { merge: true }));
  }, [quienUid, quienNombre]);
  const isCajaAbierta = useCallback(
    (rol) => cajasData[rol] && cajasData[rol].abierta === true,
    [cajasData]
  );

  return (
    <CajaContext.Provider value={{ cajasData, abrirCaja, cerrarCaja, isCajaAbierta }}>
      {children}
    </CajaContext.Provider>
  );
};

export const useCaja = () => useContext(CajaContext);
