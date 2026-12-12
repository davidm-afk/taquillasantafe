// Teclado en pantalla para el kiosco de waiver (pantallas táctiles sin teclado físico).
// modo: 'texto' (nombres), 'numero' (fechas, CP, celular) o 'correo'.
// onTecla recibe el carácter o una acción: 'BORRAR', 'ESPACIO', 'SIGUIENTE'.

const FILAS_TEXTO = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'Ñ'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M', 'Á', 'É', 'Í', 'Ó', 'Ú'],
];
const FILAS_NUMERO = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['0']];
const FILAS_CORREO = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'ñ'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', '@', '.', '_', '-'],
];
const ATAJOS_CORREO = ['@gmail.com', '@hotmail.com', '@outlook.com', '@yahoo.com', '.com', '.mx'];

// Teclas grandes: se usan con el dedo en pantallas táctiles.
const tecla = {
  minWidth: 0, flex: 1, minHeight: 66, padding: '16px 0', fontSize: '1.8rem', fontWeight: 'bold',
  borderRadius: 14, cursor: 'pointer', userSelect: 'none', touchAction: 'manipulation',
};

const TecladoPantalla = ({ modo = 'texto', onTecla }) => {
  const filas = modo === 'numero' ? FILAS_NUMERO : modo === 'correo' ? FILAS_CORREO : FILAS_TEXTO;
  // onPointerDown evita que el campo pierda el foco y responde más rápido en pantallas táctiles
  const presionar = (k) => (e) => { e.preventDefault(); onTecla(k); };
  // Pegado al fondo de la pantalla: si la página es más alta que la pantalla (varios menores,
  // pantallas bajas) el teclado sigue completo a la vista y lo de arriba se desliza.
  return (
    <div data-teclado style={{ position: 'sticky', bottom: 0, zIndex: 20, background: 'var(--bg-color)', padding: '6px 0 10px 0' }}>
    <div className="neu-box" style={{ padding: 14, width: '100%', boxSizing: 'border-box', maxWidth: modo === 'numero' ? 560 : 1200, margin: '0 auto', userSelect: 'none' }}>
      {modo === 'correo' && (
        <div style={{ display: 'flex', gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
          {ATAJOS_CORREO.map(a => (
            <button key={a} type="button" className="neu-button" onPointerDown={presionar(a)} style={{ ...tecla, flex: 'none', minHeight: 54, padding: '12px 18px', fontSize: '1.2rem' }}>{a}</button>
          ))}
        </div>
      )}
      {filas.map((fila, i) => (
        <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 8, justifyContent: 'center' }}>
          {fila.map(k => (
            <button key={k} type="button" className="neu-button" onPointerDown={presionar(k)} style={tecla}>{k}</button>
          ))}
        </div>
      ))}
      <div style={{ display: 'flex', gap: 8 }}>
        {modo !== 'numero' && (
          <button type="button" className="neu-button" onPointerDown={presionar('ESPACIO')} style={{ ...tecla, flex: 4, fontSize: '1.4rem' }}>Espacio</button>
        )}
        <button type="button" className="neu-button" onPointerDown={presionar('BORRAR')} style={{ ...tecla, flex: 2, fontSize: '1.4rem', color: 'var(--accent-danger)' }}>⌫ Borrar</button>
        <button type="button" className="neu-button" onPointerDown={presionar('SIGUIENTE')} style={{ ...tecla, flex: 2, fontSize: '1.4rem', color: 'var(--accent-blue)' }}>Siguiente →</button>
      </div>
    </div>
    </div>
  );
};

export default TecladoPantalla;
