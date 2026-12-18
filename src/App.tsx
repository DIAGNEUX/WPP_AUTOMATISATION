import { Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "./shared/components/AppLayout";
import { MiniCornerPage } from "./features/minicorner/MiniCornerPage";
import { RajafoliesWorkflowPage } from "./features/rajafolies/RajafoliesWorkflowPage";
import { HypercatPage } from "./features/hypercat/HypercatPage";
import { BonsPlansPage } from "./features/bonsplans/BonsPlansPage";

export default function App() {
  return (
    <AppLayout>
      <Routes>
        <Route path="/" element={<Navigate to="/minicorner" replace />} />
        <Route path="/minicorner" element={<MiniCornerPage />} />
        <Route path="/rajafolies" element={<RajafoliesWorkflowPage />} />
        <Route path="/hypercat" element={<HypercatPage />} />
        <Route path="/bonsplans" element={<BonsPlansPage />} />
        <Route path="*" element={<Navigate to="/minicorner" replace />} />
      </Routes>
    </AppLayout>
  );
}
