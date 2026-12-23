import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AREAS_LABEL, ESTADOS_ACCION_ABIERTOS, ESTADOS_ACCION_LABEL } from "../types/fukutsu";
import type { Action, Area } from "../types/fukutsu";

// Dependencias agrupadas por el área DE LA QUE se depende (Data, Tecnología...), no por
// el equipo que tiene la acción. Solo cuenta acciones abiertas: una acción cerrada ya no
// bloquea a nadie. El área de una dependencia es texto libre, así que se agrupa sin
// distinguir mayúsculas, tildes ni espacios ("Tecnologia" y "tecnología " son la misma).

// Paleta categórica (modo oscuro) validada contra la superficie de las tarjetas
// (--fk-blue #174b82) con el validador del skill de dataviz: pasa CVD y visión normal;
// queda bajo 3:1 de contraste, por eso cada porción tiene además su fila con nombre y
// cantidad al lado (no se identifica solo por color). Más de 7 áreas → "Otras áreas".
const COLORES = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef"];
const COLOR_OTRAS = "#8a9bb3";
const MAX_PORCIONES = 7;
const CLAVE_OTRAS = "__otras__";
const SIN_AREA = "Sin área indicada";

function claveArea(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
}

interface FilaDependencia {
  accion: Action;
  persona: string;
}

interface GrupoArea {
  clave: string;
  nombre: string;
  filas: FilaDependencia[];
  color: string;
}

function porcion(cx: number, cy: number, r: number, inicio: number, fin: number): string {
  if (fin - inicio >= Math.PI * 2 - 1e-6) {
    // Una sola porción: círculo completo (un arco de 360° no se puede dibujar con "A").
    return `M ${cx - r} ${cy} A ${r} ${r} 0 1 1 ${cx + r} ${cy} A ${r} ${r} 0 1 1 ${cx - r} ${cy} Z`;
  }
  const x1 = cx + r * Math.sin(inicio);
  const y1 = cy - r * Math.cos(inicio);
  const x2 = cx + r * Math.sin(fin);
  const y2 = cy - r * Math.cos(fin);
  const grande = fin - inicio > Math.PI ? 1 : 0;
  return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${grande} 1 ${x2} ${y2} Z`;
}

export function DependenciasPorAreaDestino({ acciones }: { acciones: Action[] }) {
  const [seleccion, setSeleccion] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);

  const { grupos, total } = useMemo(() => {
    const mapa = new Map<string, { nombres: Map<string, number>; filas: FilaDependencia[] }>();
    for (const accion of acciones) {
      if (!ESTADOS_ACCION_ABIERTOS.includes(accion.estado)) continue;
      for (const d of accion.dependencias) {
        const nombre = d.area.trim() || SIN_AREA;
        const clave = d.area.trim() ? claveArea(d.area) : claveArea(SIN_AREA);
        const g = mapa.get(clave) ?? { nombres: new Map<string, number>(), filas: [] as FilaDependencia[] };
        g.nombres.set(nombre, (g.nombres.get(nombre) ?? 0) + 1);
        g.filas.push({ accion, persona: d.persona });
        mapa.set(clave, g);
      }
    }
    // Nombre visible: la forma en que más se escribió esa área.
    const lista = [...mapa.entries()].map(([clave, g]) => ({
      clave,
      nombre: [...g.nombres.entries()].sort((a, b) => b[1] - a[1])[0][0],
      filas: g.filas,
    }));
    lista.sort((a, b) => b.filas.length - a.filas.length || a.nombre.localeCompare(b.nombre));

    const visibles = lista.slice(0, MAX_PORCIONES);
    const resto = lista.slice(MAX_PORCIONES);
    // El color sigue al área (orden alfabético), no a su posición en el ranking: así un
    // área no cambia de color cuando sube o baja de lugar.
    const porNombre = [...visibles].sort((a, b) => a.nombre.localeCompare(b.nombre)).map((g) => g.clave);
    const grupos: GrupoArea[] = visibles.map((g) => ({ ...g, color: COLORES[porNombre.indexOf(g.clave)] }));
    if (resto.length > 0) {
      grupos.push({
        clave: CLAVE_OTRAS,
        nombre: `Otras áreas (${resto.length})`,
        filas: resto.flatMap((g) => g.filas.map((f) => ({ ...f, persona: `${f.persona} · ${g.nombre}` }))),
        color: COLOR_OTRAS,
      });
    }
    return { grupos, total: lista.reduce((acc, g) => acc + g.filas.length, 0) };
  }, [acciones]);

  if (total === 0) return <p className="text-muted">No hay dependencias abiertas registradas.</p>;

  const seleccionado = grupos.find((g) => g.clave === seleccion) ?? null;
  const resaltado = hover ?? seleccion;
  const R = 90;
  const C = 100;
  // Ángulo acumulado de cada porción, calculado sin reasignar variables durante el render.
  const cortes = grupos.reduce<number[]>((acc, g) => [...acc, acc[acc.length - 1] + (g.filas.length / total) * Math.PI * 2], [0]);
  const porciones = grupos.map((g, i) => ({ g, d: porcion(C, C, R, cortes[i], cortes[i + 1]) }));
  const grupoHover = grupos.find((g) => g.clave === hover);

  function alternar(clave: string) {
    setSeleccion((s) => (s === clave ? null : clave));
  }

  return (
    <div>
      <div className="fk-dep-area-layout">
        <div className="fk-dep-pie">
          <svg viewBox="0 0 200 200" role="img" aria-label="Dependencias abiertas por área de la que se depende">
            {porciones.map(({ g, d }) => (
              <path
                key={g.clave}
                d={d}
                fill={g.color}
                stroke="var(--fk-blue)"
                strokeWidth={2}
                strokeLinejoin="round"
                opacity={resaltado && resaltado !== g.clave ? 0.35 : 1}
                style={{ cursor: "pointer", transition: "opacity 0.15s ease" }}
                onMouseEnter={() => setHover(g.clave)}
                onMouseLeave={() => setHover(null)}
                onClick={() => alternar(g.clave)}
              />
            ))}
          </svg>
          {grupoHover && (
            <div className="fk-dep-pie-tooltip" role="tooltip">
              <strong>{grupoHover.nombre}</strong>
              <span>
                {grupoHover.filas.length} dependencia(s) · {Math.round((grupoHover.filas.length / total) * 100)}%
              </span>
            </div>
          )}
        </div>

        <div className="fk-dep-area-lista">
          <p className="text-muted" style={{ margin: "0 0 8px", fontSize: "0.8rem" }}>
            {total} dependencia(s) abiertas · clic en un área para ver el detalle
          </p>
          {grupos.map((g) => (
            <button
              type="button"
              key={g.clave}
              className={`fk-dep-area-fila ${seleccion === g.clave ? "activa" : ""}`}
              onMouseEnter={() => setHover(g.clave)}
              onMouseLeave={() => setHover(null)}
              onClick={() => alternar(g.clave)}
            >
              <span className="fk-dep-area-swatch" style={{ background: g.color }} />
              <span className="fk-dep-area-nombre">{g.nombre}</span>
              <span className="fk-dep-area-cifra">
                {g.filas.length} <span className="text-muted">({Math.round((g.filas.length / total) * 100)}%)</span>
              </span>
            </button>
          ))}
        </div>
      </div>

      {seleccionado && (
        <div className="fk-dep-deep-dive">
          <div className="flex-between" style={{ marginBottom: 8 }}>
            <p style={{ margin: 0, fontWeight: 600 }}>
              Dependencias con {seleccionado.nombre} ({seleccionado.filas.length})
            </p>
            <button type="button" className="btn btn-secondary" onClick={() => setSeleccion(null)}>
              Cerrar detalle
            </button>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead>
                <tr>
                  <th>Acción</th>
                  <th>Equipo</th>
                  <th>Responsable</th>
                  <th>Depende de</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {seleccionado.filas.map((f, i) => (
                  <tr key={`${f.accion.id}-${i}`}>
                    <td>
                      <Link to={`/fukutsu/areas/${f.accion.area}?tab=acciones`}>{f.accion.titulo}</Link>
                    </td>
                    <td>{AREAS_LABEL[f.accion.area as Area] ?? f.accion.area}</td>
                    <td>{f.accion.responsable}</td>
                    <td>{f.persona}</td>
                    <td>
                      {ESTADOS_ACCION_LABEL[f.accion.estado]}
                      {f.accion.vencida && <span className="fk-badge-vencida" style={{ marginLeft: 6 }}>Vencida</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
