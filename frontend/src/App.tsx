import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { FukutsuLayout } from "./components/FukutsuLayout";
import { RutaProtegida } from "./components/RutaProtegida";
import SelectorApp from "./pages/SelectorApp";
import CambiarPassword from "./pages/CambiarPassword";
import LoginBondia from "./pages/bondia/Login";
import LoginFukutsu from "./pages/fukutsu/Login";
import DashboardGeneral from "./pages/fukutsu/DashboardGeneral";
import AreaPage from "./pages/fukutsu/AreaPage";
import Proyectos from "./pages/fukutsu/Proyectos";
import Administracion from "./pages/fukutsu/Administracion";
import AuditoriaFukutsu from "./pages/fukutsu/Auditoria";
import ParametrosFukutsu from "./pages/fukutsu/Parametros";
import CatalogoIndicadores from "./pages/fukutsu/CatalogoIndicadores";
import Dashboard from "./pages/Dashboard";
import Cuentas from "./pages/Cuentas";
import Categorias from "./pages/Categorias";
import Transacciones from "./pages/Transacciones";
import OrdenesPermanentes from "./pages/OrdenesPermanentes";
import Deudas from "./pages/Deudas";
import TransaccionesProgramadas from "./pages/TransaccionesProgramadas";
import Reportes from "./pages/Reportes";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<SelectorApp />} />

        <Route path="/bondia/login" element={<LoginBondia />} />
        <Route path="/bondia/cambiar-password" element={<CambiarPassword />} />
        <Route path="/fukutsu/login" element={<LoginFukutsu />} />
        <Route path="/fukutsu/cambiar-password" element={<CambiarPassword />} />

        <Route element={<RutaProtegida app="BONDIA" />}>
          <Route element={<Layout />}>
            <Route path="/bondia" element={<Dashboard />} />
            <Route path="/bondia/cuentas" element={<Cuentas />} />
            <Route path="/bondia/categorias" element={<Categorias />} />
            <Route path="/bondia/transacciones" element={<Transacciones />} />
            <Route path="/bondia/ordenes-permanentes" element={<OrdenesPermanentes />} />
            <Route path="/bondia/deudas" element={<Deudas />} />
            <Route path="/bondia/transacciones-programadas" element={<TransaccionesProgramadas />} />
            <Route path="/bondia/reportes" element={<Reportes />} />
          </Route>
        </Route>

        <Route element={<RutaProtegida app="FUKUTSU" />}>
          <Route element={<FukutsuLayout />}>
            <Route path="/fukutsu" element={<DashboardGeneral />} />
            <Route path="/fukutsu/areas/:area" element={<AreaPage />} />
            <Route path="/fukutsu/proyectos" element={<Proyectos />} />

            <Route element={<RutaProtegida app="FUKUTSU" rolesPermitidos={["SUPERADMIN", "ADMIN"]} />}>
              <Route path="/fukutsu/administracion" element={<Administracion />} />
              <Route path="/fukutsu/administracion/indicadores" element={<CatalogoIndicadores />} />
            </Route>
            <Route element={<RutaProtegida app="FUKUTSU" rolesPermitidos={["SUPERADMIN"]} />}>
              <Route path="/fukutsu/auditoria" element={<AuditoriaFukutsu />} />
              <Route path="/fukutsu/parametros" element={<ParametrosFukutsu />} />
            </Route>
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
