// Plantillas compartidas de WhatsApp (configuracion/plantillas).
import { useEffect, useState } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { PLANTILLAS_DEFECTO } from '../data/plantillas';

export const usePlantillas = () => {
  const [plantillas, setPlantillas] = useState(PLANTILLAS_DEFECTO);
  useEffect(() => onSnapshot(doc(db, 'configuracion', 'plantillas'),
    (s) => setPlantillas({ ...PLANTILLAS_DEFECTO, ...(s.exists() ? s.data() : {}) }),
    (err) => console.error('Plantillas:', err)), []);
  return plantillas;
};

export const guardarPlantilla = (clave, texto) =>
  setDoc(doc(db, 'configuracion', 'plantillas'), { [clave]: texto, actualizado: Date.now() }, { merge: true });
