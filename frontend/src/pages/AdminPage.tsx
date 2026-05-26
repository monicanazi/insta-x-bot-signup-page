import { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ChevronDown, Bot, Headset, Eye, Copy, LogOut, Bell } from "lucide-react";
import { getBackendPlanValue, getPlanLabel, normalizePlan, type UserPlan } from "@/utils/planAccess";

interface User {
  _id: string;
  name: string;
  email: string;
  blocked: boolean;
  createdAt: string;
  tenentId: string;
  plan?: UserPlan;
  agent?: 'AI Agent' | 'Human Agent';
}

export default function AdminPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get('https://app.instaxbot.com/api/auth/users', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const initializedUsers = response.data.map((u: User) => ({ 
        ...u, 
        plan: normalizePlan(u.plan),
        agent: u.agent || 'AI Agent' 
      }));
      setUsers(initializedUsers);
      setLoading(false);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to fetch users');
      setLoading(false);
    }
  };

  const handleBlockUser = async (userId: string, currentStatus: boolean) => {
    try {
      const token = localStorage.getItem('token');
      const tenentId = localStorage.getItem('tenentid');
      setLoading(true);
      const response = await axios.put(
        `https://app.instaxbot.com/api/auth/users/${userId}/block`,
        { currentStatus, tenentId },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (response.data.success) {
        setUsers(prevUsers =>
          prevUsers.map(user =>
            user._id === userId ? { ...user, blocked: !user.blocked } : user
          )
        );
        setError(null);
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to update user status');
    } finally {
      setLoading(false);
    }
  };

  const handlePlanChange = async (userId: string, newPlan: UserPlan) => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.patch(
        `https://app.instaxbot.com/api/auth/users/${userId}/plan`,
        { plan: getBackendPlanValue(newPlan) },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      const updatedPlan = normalizePlan(response.data?.user?.plan || newPlan);
      setUsers(prevUsers =>
        prevUsers.map(user =>
          user._id === userId ? { ...user, plan: updatedPlan } : user
        )
      );

      window.location.reload();

      const updatedUser = users.find((user) => user._id === userId);
      if (updatedUser?.tenentId) {
        const existingOverrides = localStorage.getItem('adminPlanOverrides');
        const parsedOverrides = existingOverrides ? JSON.parse(existingOverrides) : {};
        parsedOverrides[updatedUser.tenentId] = getPlanLabel(updatedPlan);
        localStorage.setItem('adminPlanOverrides', JSON.stringify(parsedOverrides));

        window.dispatchEvent(new CustomEvent('admin-plan-updated', {
          detail: {
            tenentId: updatedUser.tenentId,
            plan: getPlanLabel(updatedPlan),
          },
        }));
      }

      setError(null);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to update user plan');
    }
  };

  const handleAgentChange = (userId: string, newAgent: 'AI Agent' | 'Human Agent') => {
    setUsers(prevUsers =>
      prevUsers.map(user =>
        user._id === userId ? { ...user, agent: newAgent } : user
      )
    );
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('isAdmin');
    localStorage.removeItem('tenentid');
    localStorage.removeItem('wstoken');
    localStorage.removeItem('plan');
    navigate('/login');
  };

  const filteredUsers = users.filter(user =>
    user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    user.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const truncateId = (id: string) => {
    if (!id) return "N/A";
    return id.length > 15 ? `${id.substring(0, 15)}...` : id;
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-screen bg-[#f0f2f5]">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#ef6c00]"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f0f2f5] p-8 font-sans">
      <div className="max-w-7xl mx-auto">

        {/* ── Header ── */}
        <div className="flex justify-between items-center mb-10">
          <div>
            <h1 className="text-3xl font-extrabold text-[#1a1c21] tracking-tight">Admin Dashboard</h1>
            <p className="text-sm text-slate-500 mt-1">Manage users, plans, and system agents</p>
          </div>
          <div className="flex items-center gap-4">
            <Button
              onClick={() => navigate('/dashboardnotification')}
              className="bg-[#ef6c00] hover:bg-[#d45f00] text-white shadow-md flex items-center gap-2 px-5 py-6 rounded-lg transition-all"
            >
              <Bell className="w-4 h-4" />
              Notifications
            </Button>
            <Button
              onClick={handleLogout}
              variant="outline"
              className="border-slate-300 text-slate-600 hover:bg-slate-100 px-5 py-6 rounded-lg flex items-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              Logout
            </Button>
          </div>
        </div>

        {error && (
          <div className="bg-red-50 border-l-4 border-red-500 text-red-800 px-6 py-4 rounded-lg shadow-sm mb-6 animate-in fade-in slide-in-from-top-4">
            <p className="font-semibold text-sm">{error}</p>
          </div>
        )}

        <div className="mb-8 relative max-w-lg">
          <Input
            type="text"
            placeholder="Search users by name or email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="bg-white border-slate-200 focus:ring-2 focus:ring-[#ef6c00] focus:border-[#ef6c00] h-12 px-5 rounded-xl shadow-sm transition-all text-slate-700"
          />
        </div>

        <div className="bg-white rounded-2xl shadow-[0_4px_20px_rgba(0,0,0,0.05)] border border-slate-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100">
              <thead className="bg-[#fcfdfe]">
                <tr>
                  <th className="px-8 py-5 text-left text-[11px] font-bold text-slate-400 uppercase tracking-widest">User Details</th>
                  <th className="px-8 py-5 text-left text-[11px] font-bold text-slate-400 uppercase tracking-widest">Account Status</th>
                  <th className="px-8 py-5 text-left text-[11px] font-bold text-slate-400 uppercase tracking-widest">Billing Plan</th>
                  <th className="px-8 py-5 text-left text-[11px] font-bold text-slate-400 uppercase tracking-widest">Assigned Agent</th>
                  <th className="px-8 py-5 text-left text-[11px] font-bold text-slate-400 uppercase tracking-widest">Joined On</th>
                  <th className="px-8 py-5 text-left text-[11px] font-bold text-slate-400 uppercase tracking-widest">Tenant ID</th>
                  <th className="px-8 py-5 text-center text-[11px] font-bold text-slate-400 uppercase tracking-widest">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-50">
                {filteredUsers.map((user) => (
                  <tr key={user._id} className="hover:bg-[#fbfcfe] transition-all group">
                    <td className="px-8 py-6 whitespace-nowrap">
                      <div className="text-[14px] font-bold text-slate-800 group-hover:text-[#ef6c00] transition-colors">{user.name}</div>
                      <div className="text-[12px] text-slate-400 font-medium">{user.email}</div>
                    </td>
                    
                    <td className="px-8 py-6 whitespace-nowrap">
                      <span className={`px-3 py-1 inline-flex text-[11px] leading-4 font-bold rounded-md uppercase tracking-wide ${
                        user.blocked ? 'bg-rose-50 text-rose-600 border border-rose-100' : 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                      }`}>
                        {user.blocked ? 'Blocked' : 'Active'}
                      </span>
                    </td>
                    
                    <td className="px-8 py-6 whitespace-nowrap">
                      <DropdownMenu>
                        <DropdownMenuTrigger className="flex items-center gap-2 px-3 py-1.5 text-xs font-bold border border-slate-100 rounded-lg bg-[#f8f9fb] hover:bg-white hover:border-[#ef6c00] outline-none transition-all shadow-sm">
                          <span className={normalizePlan(user.plan) === 'pro' ? 'text-[#ef6c00]' : 'text-slate-600'}>
                            {getPlanLabel(user.plan)}
                          </span>
                          <ChevronDown className="w-3 h-3 text-slate-400" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" className="bg-white shadow-xl border-slate-100 rounded-xl p-1.5 min-w-[120px]">
                          <DropdownMenuItem onClick={() => handlePlanChange(user._id, 'free')} className="px-3 py-2 text-xs font-semibold cursor-pointer hover:bg-slate-50 rounded-md">Free</DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handlePlanChange(user._id, 'pro')} className="px-3 py-2 text-xs font-semibold cursor-pointer text-[#ef6c00] hover:bg-orange-50 rounded-md">Pro</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>

                    <td className="px-8 py-6 whitespace-nowrap">
                      <DropdownMenu>
                        <DropdownMenuTrigger className="flex items-center gap-2 px-3 py-2 text-[11px] font-bold border border-slate-100 rounded-lg bg-[#f8f9fb] hover:bg-white hover:border-[#ef6c00] outline-none min-w-[130px] transition-all">
                          {user.agent === 'Human Agent' ? (
                            <>
                              {/* Icon in Orange, Text in Black */}
                              <Headset className="w-3.5 h-3.5 text-[#ef6c00]" />
                              <span className="text-slate-900">Human Agent</span>
                            </>
                          ) : (
                            <>
                              {/* Icon in Orange, Text in Black */}
                              <Bot className="w-3.5 h-3.5 text-[#ef6c00]" />
                              <span className="text-slate-900 uppercase tracking-tight">AI Agent</span>
                            </>
                          )}
                          <ChevronDown className="w-3 h-3 text-slate-300 ml-auto" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" className="bg-white shadow-2xl border-slate-50 rounded-xl p-2 min-w-[160px]">
                          <DropdownMenuItem onClick={() => handleAgentChange(user._id, 'AI Agent')} className="flex items-center gap-3 px-3 py-2.5 text-xs font-bold cursor-pointer hover:bg-slate-50 rounded-lg group">
                            {/* Logo in Orange */}
                            <Bot className="w-4 h-4 text-[#ef6c00]" />
                            <span className="text-slate-900">AI Agent</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleAgentChange(user._id, 'Human Agent')} className="flex items-center gap-3 px-3 py-2.5 text-xs font-bold cursor-pointer hover:bg-slate-50 rounded-lg group border-t border-slate-50 mt-1">
                            {/* Logo in Orange, Word in Black */}
                            <Headset className="w-4 h-4 text-[#ef6c00]" />
                            <span className="text-slate-900">Human Agent</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>

                    <td className="px-8 py-6 whitespace-nowrap text-[12px] font-medium text-slate-400">
                      {new Date(user.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                    </td>

                    <td className="px-8 py-6 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                          <span className="text-[11px] font-mono font-bold text-slate-400 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-100" title={user.tenentId}>
                              {truncateId(user.tenentId)}
                          </span>
                          <button onClick={() => navigator.clipboard.writeText(user.tenentId)} className="p-1.5 hover:bg-slate-100 rounded-md transition-colors group">
                            <Copy className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#ef6c00]" />
                          </button>
                      </div>
                    </td>

                    <td className="px-8 py-6 whitespace-nowrap">
                      <div className="flex items-center justify-center gap-4">
                        <button 
                          className="p-2 rounded-lg hover:bg-[#ef6c0015] text-slate-300 hover:text-[#ef6c00] transition-all"
                          title="View Details"
                        >
                          <Eye className="w-5 h-5" />
                        </button>

                        <Button
                          size="sm"
                          onClick={() => handleBlockUser(user._id, user.blocked)}
                          className={`${
                            user.blocked 
                              ? 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-sm' 
                              : 'bg-white border-2 border-rose-100 text-rose-500 hover:bg-rose-50'
                          } font-bold text-[11px] h-9 px-5 uppercase tracking-wide rounded-lg transition-all`}
                        >
                          {user.blocked ? 'Unblock' : 'Block User'}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filteredUsers.length === 0 && (
            <div className="p-20 text-center bg-white">
               <div className="text-slate-300 mb-2 font-bold text-lg uppercase tracking-widest">No matching users found</div>
               <p className="text-slate-400 text-sm">Try adjusting your search criteria</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

