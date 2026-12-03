import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import Login from "./pages/auth/Login";
import Register from "./pages/auth/Register";
import ForgotPassword from "./pages/auth/ForgotPassword";
import Website from "./pages/website/Website";
import AdminLayout from "./layouts/AdminLayout";
import CustomerLayout from "./layouts/CustomerLayout";
import AdminDashboard from "./pages/admin/Dashboard";
import Requests from "./pages/admin/Requests";
import Customers from "./pages/admin/Customers";
import Billing from "./pages/admin/Billing";
import Gallery from "./pages/admin/Gallery";
import Settings from "./pages/admin/Settings";
import Services from "./pages/admin/Services";
import PasswordResetRequests from "./pages/admin/PasswordResetRequests";
import ManagementStaff from "./pages/admin/ManagementStaff";
import ManagementDashboard from "./pages/customer/ManagementDashboard";
import CustomerDashboard from "./pages/customer/Dashboard";
import BookService from "./pages/customer/BookService";
import MyRequests from "./pages/customer/MyRequests";
import MyBills from "./pages/customer/MyBills";

export default function App() {
  return <BrowserRouter><AuthProvider><Routes>
    <Route path="/" element={<Website/>}/>
    <Route path="/login" element={<Login/>}/>
    <Route path="/register" element={<Register/>}/>
    <Route path="/forgot-password" element={<ForgotPassword/>}/>
    <Route path="/admin" element={<ProtectedRoute role="admin"><AdminLayout/></ProtectedRoute>}>
      <Route index element={<AdminDashboard/>}/>
      <Route path="requests" element={<Requests/>}/>
      <Route path="book" element={<BookService/>}/>
      <Route path="customers" element={<Customers/>}/>
      <Route path="billing" element={<Billing/>}/>
      <Route path="gallery" element={<Gallery/>}/>
      <Route path="services" element={<Services/>}/>
      <Route path="password-reset-requests" element={<PasswordResetRequests/>}/>
      <Route path="management-staff" element={<ManagementStaff/>}/>
      <Route path="settings" element={<Settings/>}/>
    </Route>
    <Route path="/management" element={<ProtectedRoute role="management"><CustomerLayout/></ProtectedRoute>}>
      <Route index element={<ManagementDashboard/>}/>
      <Route path="book" element={<BookService/>}/>
      <Route path="requests" element={<MyRequests/>}/>
      <Route path="bills" element={<MyBills/>}/>
    </Route>
    <Route path="/customer" element={<ProtectedRoute role="customer"><CustomerLayout/></ProtectedRoute>}>
      <Route index element={<CustomerDashboard/>}/>
      <Route path="book" element={<BookService/>}/>
      <Route path="requests" element={<MyRequests/>}/>
      <Route path="bills" element={<MyBills/>}/>
    </Route>
    <Route path="*" element={<Navigate to="/" replace/>}/>
  </Routes><ToastContainer position="top-right" autoClose={3000}/></AuthProvider></BrowserRouter>;
}
