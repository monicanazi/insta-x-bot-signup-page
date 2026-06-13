import { useState, useEffect, useRef } from 'react';
import { RefreshCw, ChevronLeft, ChevronRight, Instagram, ChevronDown, Download, MapPin } from 'lucide-react';
import * as XLSX from 'xlsx';
import { getWithExpiry } from '../utils/storage';

interface Product {
  sku?: string;
  product_name?: string;
  quantity?: number;
  price?: number | string;
}

interface Order {
  id: string;
  date: string;
  name: string;
  customer_name: string;
  username: string;
  phoneNumber: string;
  products: Product[];
  totalAmount: number;
  status: string;
  billNo?: string;
  paymentStatus?: string;
  paymentMethod?: string;
  address?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  pincode?: string;
  country?: string;
  fullAddress?: string;
  landmark?: string;
  trackingNumber?: string;
}

interface ApiResponse {
  success: boolean;
  data: Order[];
  pagination: {
    currentPage: number;
    totalPages: number;
    totalOrders: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
}

// --- CUSTOM DROPDOWN COMPONENT FOR MOBILE VIEW ---
interface CustomDropdownProps {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  placeholder?: string;
  disabled?: boolean;
  isSmall?: boolean;
}

const CustomDropdown = ({ value, onChange, options, placeholder, disabled, isSmall }: CustomDropdownProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (option: string) => {
    if (!disabled) {
      onChange(option);
      setIsOpen(false);
    }
  };

  return (
    <div className={`relative ${isSmall ? 'w-full' : 'w-full'}`} ref={dropdownRef}>
      <button
        onClick={() => !disabled && setIsOpen(!isOpen)}
        disabled={disabled}
        className={`w-full flex items-center justify-between border border-gray-300 rounded-md bg-white text-left transition-all
          ${isSmall ? 'px-3 py-2 text-sm' : 'px-4 py-2 text-sm'}
          ${isOpen ? 'ring-2 ring-orange-500 border-orange-500' : 'hover:border-orange-500'}
          ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
        `}
      >
        <span className={`block truncate ${!value && placeholder ? 'text-gray-500' : 'text-gray-700'}`}>
          {value || placeholder || 'Select'}
        </span>
        <ChevronDown className={`text-gray-400 transition-transform flex-shrink-0 ${isSmall ? 'w-4 h-4' : 'w-4 h-4'} ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute z-[9999] w-full mt-1 bg-white border border-gray-200 rounded-md shadow-xl max-h-60 overflow-y-auto">
          {placeholder && (
            <div
              onClick={() => handleSelect('')}
              className={`cursor-pointer select-none relative ${isSmall ? 'px-3 py-2 text-sm' : 'px-4 py-2 text-sm'} text-gray-500 hover:bg-orange-500 hover:text-white`}
            >
              {placeholder}
            </div>
          )}
          {options.map((option) => (
            <div
              key={option}
              onClick={() => handleSelect(option)}
              className={`cursor-pointer select-none relative ${isSmall ? 'px-3 py-2 text-sm' : 'px-4 py-2 text-sm'}
                ${value === option ? 'bg-orange-50 text-orange-600 font-medium' : 'text-gray-700'}
                hover:bg-orange-500 hover:text-white transition-colors
              `}
            >
              {option}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
// -----------------------------------------------------------

const OrderManagement = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalOrders, setTotalOrders] = useState(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [itemsPerPage] = useState(20);
  const [expandedAddresses, setExpandedAddresses] = useState(new Set<string>());
  const [expandedMobileOrders, setExpandedMobileOrders] = useState<Set<string>>(new Set());
  const [updatingStatus, setUpdatingStatus] = useState<string | null>(null);
  const [isMobileView, setIsMobileView] = useState(false);
  const [downloadingExcel, setDownloadingExcel] = useState(false);
  const [isDownloadMenuOpen, setIsDownloadMenuOpen] = useState(false);
  const downloadMenuRef = useRef<HTMLDivElement>(null);
  const [showDebugInfo, setShowDebugInfo] = useState(false);

  const toggleMobileOrderExpansion = (orderId: string) => {
    setExpandedMobileOrders(prev => {
      const next = new Set(prev);
      if (next.has(orderId)) {
        next.delete(orderId);
      } else {
        next.add(orderId);
      }
      return next;
    });
  };

  useEffect(() => {
    const handleResize = () => setIsMobileView(window.innerWidth < 768);
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (downloadMenuRef.current && !downloadMenuRef.current.contains(event.target as Node)) {
        setIsDownloadMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const API_BASE_URL = 'https://nonevangelically-frazzled-sylvie.ngrok-free.dev/api';

  const statusOptions = [
    'CREATED', 'PENDING', 'PROCESSING', 'PAID',
    'SHIPPED', 'DELIVERED', 'COMPLETED', 'CANCELLED',
    'FAILED', 'HOLDED', 'PRINTED', 'PACKED'
  ];

  const formatPrice = (price: any): string => {
    if (price === null || price === undefined) return '0.00';
    if (typeof price === 'object' && price !== null) {
      if (price.$numberInt !== undefined) return parseFloat(price.$numberInt).toFixed(2);
      if (price.$numberLong !== undefined) return parseFloat(price.$numberLong).toFixed(2);
      if (price.$numberDecimal !== undefined) return parseFloat(price.$numberDecimal).toFixed(2);
      if (price.$numberDouble !== undefined) return parseFloat(price.$numberDouble).toFixed(2);
    }
    const numPrice = parseFloat(String(price));
    return !isNaN(numPrice) ? numPrice.toFixed(2) : '0.00';
  };

  const safeString = (value: any): string => {
    if (value === null || value === undefined) return '';
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value);
  };

  const safeNumber = (value: any): number => {
    if (value === null || value === undefined) return 0;
    if (typeof value === 'object' && value !== null) {
      if (value.$numberInt !== undefined) return parseInt(value.$numberInt, 10);
      if (value.$numberLong !== undefined) return parseInt(value.$numberLong, 10);
    }
    const num = parseFloat(String(value));
    return !isNaN(num) ? num : 0;
  };

  const formatCompleteAddress = (order: Order): string => {
    const parts = [
      safeString(order.address),
      safeString(order.landmark),
      safeString(order.city),
      safeString(order.state),
      safeString(order.country),
      safeString(order.zipCode || order.pincode)
    ].filter(part => part && part !== '');
    return parts.length > 0 ? parts.join(', ') : 'N/A';
  };

  const getShortAddress = (order: Order): string => {
    const parts = [safeString(order.city), safeString(order.state)].filter(part => part && part !== '');
    return parts.length > 0 ? parts.join(', ') : 'N/A';
  };

  const getTenentId = () => {
    try {
      return getWithExpiry('tenentid') || '';
    } catch (error) {
      console.error('Error accessing localStorage:', error);
      return '';
    }
  };

  const toggleAddressExpansion = (orderId: string) => {
    const newExpanded = new Set(expandedAddresses);
    newExpanded.has(orderId) ? newExpanded.delete(orderId) : newExpanded.add(orderId);
    setExpandedAddresses(newExpanded);
  };

  // ---- EXCEL DOWNLOAD FUNCTIONS ----
  const downloadAllOrdersAsExcel = async () => {
    setDownloadingExcel(true);
    const tenentId = getTenentId();

    if (!tenentId) {
      setError('Tenant ID not found. Please login again.');
      setDownloadingExcel(false);
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/orderroute/fetch-orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'ngrok-skip-browser-warning': 'true'
        },
        body: JSON.stringify({
          page: 1,
          limit: totalOrders || 10000,
          tenentId,
          ...(searchTerm && { search: searchTerm }),
          ...(statusFilter && { status: statusFilter })
        })
      });

      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);

      const result: ApiResponse = await response.json();
      if (!result.success) throw new Error('Failed to fetch orders for export');

      exportToExcel(result.data);
    } catch (err) {
      console.error('Error downloading Excel:', err);
      setError(err instanceof Error ? err.message : 'Failed to download Excel');
    } finally {
      setDownloadingExcel(false);
    }
  };

  const downloadCurrentPageAsExcel = () => {
    exportToExcel(orders);
  };

  const exportToExcel = (data: Order[]) => {
    const wb = XLSX.utils.book_new();

    // ---- Sheet 1: Orders Summary ----
    const ordersSheetData = data.map(order => ({
      'Order ID': safeString(order.id),
      'Date': safeString(order.date),
      'Bill No': safeString(order.billNo),
      'Customer Name': safeString(order.customer_name || order.name),
      'Instagram Name': safeString(order.name),
      'Instagram Handle': `@${safeString(order.username)}`,
      'Phone Number': safeString(order.phoneNumber),
      'Status': safeString(order.status),
      'Payment Status': safeString(order.paymentStatus),
      'Payment Method': safeString(order.paymentMethod),
      'Total Amount (₹)': parseFloat(formatPrice(order.totalAmount)),
      'Total Items': order.products.reduce((acc, p) => acc + safeNumber(p.quantity || 1), 0),
      'Address': safeString(order.address),
      'Landmark': safeString(order.landmark),
      'City': safeString(order.city),
      'State': safeString(order.state),
      'Country': safeString(order.country),
      'Zip / Pincode': safeString(order.zipCode || order.pincode),
      'Full Address': formatCompleteAddress(order),
      'Tracking Number': safeString(order.trackingNumber),
    }));

    const ordersSheet = XLSX.utils.json_to_sheet(ordersSheetData);
    const orderColWidths = [
      { wch: 20 }, { wch: 18 }, { wch: 14 }, { wch: 22 }, { wch: 20 },
      { wch: 20 }, { wch: 16 }, { wch: 14 }, { wch: 16 }, { wch: 16 },
      { wch: 18 }, { wch: 12 }, { wch: 30 }, { wch: 20 }, { wch: 16 },
      { wch: 16 }, { wch: 14 }, { wch: 14 }, { wch: 50 }, { wch: 20 },
    ];
    ordersSheet['!cols'] = orderColWidths;
    XLSX.utils.book_append_sheet(wb, ordersSheet, 'Orders Summary');

    // ---- Sheet 2: Products Detail ----
    const productsSheetData: Record<string, any>[] = [];
    data.forEach(order => {
      if (order.products && order.products.length > 0) {
        order.products.forEach(product => {
          productsSheetData.push({
            'Order ID': safeString(order.id),
            'Date': safeString(order.date),
            'Customer Name': safeString(order.customer_name || order.name),
            'Phone Number': safeString(order.phoneNumber),
            'Status': safeString(order.status),
            'SKU': safeString(product.sku),
            'Product Name': safeString(product.product_name || product.sku || 'Unnamed Product'),
            'Quantity': safeNumber(product.quantity || 1),
            'Unit Price (₹)': parseFloat(formatPrice(product.price)),
            'Line Total (₹)': parseFloat(formatPrice(safeNumber(product.price) * safeNumber(product.quantity || 1))),
          });
        });
      }
    });

    const productsSheet = XLSX.utils.json_to_sheet(productsSheetData);
    productsSheet['!cols'] = [
      { wch: 20 }, { wch: 18 }, { wch: 22 }, { wch: 16 },
      { wch: 14 }, { wch: 18 }, { wch: 30 }, { wch: 10 },
      { wch: 16 }, { wch: 16 },
    ];
    XLSX.utils.book_append_sheet(wb, productsSheet, 'Products Detail');

    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10);
    const filterPart = statusFilter ? `_${statusFilter}` : '';
    const searchPart = searchTerm ? `_${searchTerm.replace(/\s+/g, '-').slice(0, 20)}` : '';
    const fileName = `orders${filterPart}${searchPart}_${dateStr}.xlsx`;

    XLSX.writeFile(wb, fileName);
  };
  // ---- END EXCEL DOWNLOAD FUNCTIONS ----

  const updateOrderStatus = async (orderId: string, newStatus: string) => {
    setUpdatingStatus(orderId);
    const tenentId = getTenentId();

    if (!tenentId) {
      setError('Tenant ID not found. Please login again.');
      setUpdatingStatus(null);
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/orderroute/update-status/${orderId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'ngrok-skip-browser-warning': 'true'
        },
        body: JSON.stringify({ tenentId, status: newStatus.toUpperCase() })
      });

      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);

      const result = await response.json();
      if (result.success) {
        setOrders(prev =>
          prev.map(order =>
            order.id === orderId ? { ...order, status: newStatus.toUpperCase() } : order
          )
        );
        setError('');
      } else {
        throw new Error(result.message || 'Failed to update order status');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update order status');
    } finally {
      setUpdatingStatus(null);
    }
  };

  const fetchOrders = async (page: number, search: string, status: string, limit: number) => {
    setLoading(true);
    setError('');

    const tenentId = getTenentId();
    if (!tenentId) {
      setError('Tenant ID not found. Please login again.');
      setLoading(false);
      return;
    }

    try {
      const requestBody = {
        page, limit, tenentId,
        ...(search && { search }),
        ...(status && { status })
      };

      const response = await fetch(`${API_BASE_URL}/orderroute/fetch-orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'ngrok-skip-browser-warning': 'true'
        },
        body: JSON.stringify(requestBody)
      });

      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);

      const result: ApiResponse = await response.json();

      if (result.success) {
        const cleanOrders = result.data.map(order => ({
          ...order,
          id: safeString(order.id),
          name: safeString(order.name),
          customer_name: safeString(order.customer_name),
          username: safeString(order.username),
          totalAmount: safeNumber(order.totalAmount),
          status: safeString(order.status),
          products: Array.isArray(order.products) ? order.products.map(product => ({
            ...product,
            quantity: safeNumber(product.quantity),
            price: safeNumber(product.price)
          })) : []
        }));

        setOrders(cleanOrders);
        setCurrentPage(safeNumber(result.pagination.currentPage));
        setTotalPages(safeNumber(result.pagination.totalPages));
        setTotalOrders(safeNumber(result.pagination.totalOrders));
        setError('');
      } else {
        throw new Error('Failed to fetch orders');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error fetching orders. Please check your connection.');
      setOrders([]);
      setCurrentPage(1);
      setTotalPages(1);
      setTotalOrders(0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (currentPage === 1) {
        fetchOrders(1, searchTerm, statusFilter, itemsPerPage);
      } else {
        setCurrentPage(1);
      }
    }, 500);
    return () => clearTimeout(timeoutId);
  }, [searchTerm]);

  useEffect(() => {
    if (currentPage === 1) {
      fetchOrders(1, searchTerm, statusFilter, itemsPerPage);
    } else {
      setCurrentPage(1);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchOrders(currentPage, searchTerm, statusFilter, itemsPerPage);
  }, [currentPage]);

  useEffect(() => {
    fetchOrders(1, '', '', itemsPerPage);
  }, []);

  const handlePrevPage = () => { if (currentPage > 1 && !loading) setCurrentPage(currentPage - 1); };
  const handleNextPage = () => { if (currentPage < totalPages && !loading) setCurrentPage(currentPage + 1); };
  const handlePageClick = (pageNumber: number) => { if (pageNumber !== currentPage && !loading) setCurrentPage(pageNumber); };
  const handleStatusFilterChange = (status: string) => setStatusFilter(status);

  const getStatusBadgeColor = (status: string) => {
    const normalizedStatus = safeString(status).toUpperCase();
    switch (normalizedStatus) {
      case 'COMPLETED': case 'DELIVERED': return 'bg-emerald-50 text-emerald-700';
      case 'PENDING': case 'CREATED': return 'bg-amber-50 text-amber-700';
      case 'PROCESSING': case 'PAID': return 'bg-sky-50 text-sky-700';
      case 'SHIPPED': return 'bg-indigo-50 text-indigo-700';
      case 'CANCELLED': case 'FAILED': return 'bg-rose-50 text-rose-700';
      case 'HOLDED': return 'bg-orange-50 text-orange-700';
      case 'PRINTED': case 'PACKED': return 'bg-teal-50 text-teal-700';
      default: return 'bg-slate-100 text-slate-700';
    }
  };

  const generatePageNumbers = () => {
    const pageNumbers = [];
    const maxPagesToShow = 5;
    if (totalPages <= maxPagesToShow) {
      for (let i = 1; i <= totalPages; i++) pageNumbers.push(i);
    } else {
      let startPage = Math.max(1, currentPage - Math.floor(maxPagesToShow / 2));
      let endPage = Math.min(totalPages, startPage + maxPagesToShow - 1);
      if (endPage - startPage < maxPagesToShow - 1) startPage = Math.max(1, endPage - maxPagesToShow + 1);
      for (let i = startPage; i <= endPage; i++) pageNumbers.push(i);
    }
    return pageNumbers;
  };

  return (
    <div className="w-full space-y-5">

      {/* Header Section */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-7 md:p-8 w-full">
        <div className="flex flex-col gap-4 w-full">

          {/* ── Row 1: Search input + Download button in one flex row ── */}
          <div className="flex items-center gap-3 w-full">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search orders, names, phone..."
              className="flex-1 min-w-0 px-3.5 border border-[#E0E0E0] rounded-lg focus:border-[#E8611A] outline-none text-sm bg-white h-11 transition focus:ring-2 focus:ring-[#E8611A]/10"
            />

            {/* Download button — 44x44px rounded circle */}
            <div className="relative flex-shrink-0" ref={downloadMenuRef}>
              <button
                type="button"
                onClick={() => setIsDownloadMenuOpen((prev) => !prev)}
                disabled={loading}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-orange-500 to-red-600 text-white shadow-md transition-all hover:shadow-lg active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download className="w-4 h-4 flex-shrink-0" />
              </button>

              {isDownloadMenuOpen && (
                <div className="absolute right-0 top-full z-20 mt-2 w-44 rounded-xl border border-orange-100 bg-white p-2 shadow-xl">
                  <button
                    onClick={() => {
                      downloadCurrentPageAsExcel();
                      setIsDownloadMenuOpen(false);
                    }}
                    disabled={loading || orders.length === 0}
                    title="Download orders on this page as Excel"
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#E8611A] to-[#D44010] px-3 py-2 text-sm text-white transition-all hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Download className="w-4 h-4 flex-shrink-0" />
                    <span>This Page</span>
                  </button>

                  <button
                    onClick={() => {
                      downloadAllOrdersAsExcel();
                      setIsDownloadMenuOpen(false);
                    }}
                    disabled={loading || downloadingExcel || totalOrders === 0}
                    title={`Download all ${totalOrders.toLocaleString()} matching orders as Excel`}
                    className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#E8611A] to-[#D44010] px-3 py-2 text-sm text-white transition-all hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {downloadingExcel ? (
                      <RefreshCw className="w-4 h-4 animate-spin flex-shrink-0" />
                    ) : (
                      <Download className="w-4 h-4 flex-shrink-0" />
                    )}
                    <span>{downloadingExcel ? 'Preparing...' : `All (${totalOrders.toLocaleString()})`}</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* ── Row 2: Status filter (compact & left-aligned below search) ── */}
          <div className="max-w-[220px] w-full">
            <select
              value={statusFilter}
              onChange={(e) => handleStatusFilterChange(e.target.value)}
              className="w-full px-3.5 border border-[#E0E0E0] rounded-lg focus:border-[#E8611A] outline-none bg-white text-sm text-slate-700 h-11 cursor-pointer transition focus:ring-2 focus:ring-[#E8611A]/10"
            >
              <option value="">All Statuses</option>
              {statusOptions.map(status => (
                <option key={status} value={status}>{status}</option>
              ))}
            </select>
          </div>

        </div>

        {/* Pagination Info inline separated by | */}
        <div className="mt-3.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] md:text-xs text-slate-400 font-medium tracking-tight">
          <span>Total: <strong className="text-slate-700 font-bold">{totalOrders}</strong></span>
          <span className="text-slate-200">|</span>
          <span>Showing: <strong className="text-slate-700 font-bold">{orders.length}</strong></span>
          <span className="text-slate-200">|</span>
          <span>Page <strong className="text-[#E8611A] font-bold">{currentPage}</strong> of <strong className="text-[#E8611A] font-bold">{totalPages}</strong></span>
          {statusFilter && (
            <>
              <span className="text-slate-200">|</span>
              <span className="rounded bg-orange-50/80 px-1.5 py-0.5 text-[10px] font-bold text-[#E8611A] border border-orange-100/40 uppercase tracking-wide">{statusFilter}</span>
            </>
          )}
        </div>
      </div>

      {/* Error Message — Compact Inline Alert */}
      {error && (
        <div className="bg-[#FFF3F0] border-l-[3px] border-[#E8611A] rounded-[6px] py-2.5 px-3.5 text-[13px] text-red-800 flex flex-col gap-1.5 shadow-sm">
          <div className="flex gap-2 items-center">
            <span className="text-base leading-none">⚠️</span>
            <div><strong className="font-semibold text-red-900">Error: </strong>{error}</div>
          </div>
          <button
            type="button"
            onClick={() => setShowDebugInfo(!showDebugInfo)}
            className="text-xs text-slate-500 hover:text-slate-700 underline text-left mt-0.5 self-start"
          >
            {showDebugInfo ? 'Hide debug info' : 'Show debug info'}
          </button>
          {showDebugInfo && (
            <div className="mt-2 p-2 bg-white/60 rounded border border-red-100 text-xs text-slate-600 font-mono space-y-0.5">
              <p>API URL: {API_BASE_URL}</p>
              <p>Current Page: {currentPage}</p>
              <p>Total Pages: {totalPages}</p>
              <p>Total Orders: {totalOrders}</p>
              <p>Orders on This Page: {orders.length}</p>
              <p>Status Filter: {statusFilter || 'None'}</p>
              <p>Search Term: {searchTerm || 'None'}</p>
              <p>Loading: {loading ? 'Yes' : 'No'}</p>
              <p>Items Per Page: {itemsPerPage}</p>
              <p>Expected Skip: {(currentPage - 1) * itemsPerPage}</p>
            </div>
          )}
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="bg-[#FFF3F0] border-l-[3px] border-[#E8611A] rounded-[6px] py-2.5 px-3.5 text-[13px] text-orange-800 shadow-sm">
          <div className="flex items-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-[#E8611A]" />
            <p className="font-medium">Loading orders...</p>
          </div>
        </div>
      )}

      {/* Orders Table or Mobile Cards */}
      <div className="bg-transparent md:bg-white rounded-2xl md:shadow-sm md:border relative w-full overflow-hidden">
        {!loading && orders.length === 0 && !error ? (
          <div className="text-center py-12 px-4 w-full">
            <p className="text-gray-500 text-[15px]">No orders found</p>
            <p className="text-gray-400 text-[13px] mt-2">
              {searchTerm || statusFilter
                ? 'Try adjusting your search or filter criteria'
                : 'No orders available at the moment'
              }
            </p>
            {currentPage > 1 && (
              <button
                type="button"
                onClick={() => setCurrentPage(1)}
                className="mt-4 h-11 rounded-lg bg-gradient-to-r from-[#E8611A] to-[#D44010] px-6 text-xs font-semibold text-white shadow-sm transition hover:opacity-95"
              >
                Go to First Page
              </button>
            )}
          </div>
        ) : isMobileView ? (
          // MOBILE VIEW - Ultra-Compact Expandable Card Layout
          <div className="py-3 px-0.5 space-y-3.5 w-full">
            {orders.map(order => {
              const isExpanded = expandedMobileOrders.has(order.id);
              return (
                <div
                  key={order.id}
                  onClick={() => toggleMobileOrderExpansion(order.id)}
                  className="bg-white rounded-2xl border border-slate-100 shadow-[0_2px_8px_rgba(0,0,0,0.03)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.05)] transition-all duration-200 w-full p-4 cursor-pointer hover:border-slate-200 active:bg-slate-50/50"
                >

                  {/* ── Top Header Section (Matching Reference Layout Perfectly) ── */}
                  <div className="flex items-start justify-between w-full">
                    <div className="flex items-start gap-3 min-w-0">
                      {/* Left Icon Badge */}
                      <div className="w-10 h-10 rounded-xl bg-orange-50 flex items-center justify-center flex-shrink-0 border border-orange-100/50">
                        <Instagram className="w-5 h-5 text-[#E8611A]" />
                      </div>
                      {/* Customer Info Stack */}
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-800 truncate tracking-tight">{order.customer_name || order.name || 'Customer'}</div>
                        <div className="text-xs font-semibold text-indigo-600 mt-0.5 truncate">@{order.username || 'N/A'}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5 font-medium">{order.date || 'N/A'}</div>
                      </div>
                    </div>

                    {/* Right Info Stack */}
                    <div className="flex flex-col items-end flex-shrink-0 gap-1">
                      <div className="text-base font-extrabold text-slate-900 tracking-tight">
                        ₹{formatPrice(order.totalAmount)}
                      </div>
                      {/* Order ID Badge */}
                      <div className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-indigo-50/70 text-indigo-600 uppercase tracking-wide">
                        #{order.id}
                      </div>
                      {/* Status Badge */}
                      <div className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wide ${getStatusBadgeColor(order.status)}`}>
                        {order.status}
                      </div>
                      {/* Edit Button stacked beautifully underneath just like the screenshot! */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleMobileOrderExpansion(order.id);
                        }}
                        className="h-6 px-2.5 rounded-full border border-slate-200 bg-white text-[9px] font-bold text-slate-500 hover:text-slate-700 hover:bg-slate-50 flex items-center gap-1 transition shadow-sm mt-0.5"
                      >
                        <ChevronDown className={`w-3 h-3 text-slate-400 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                        <span>{isExpanded ? 'CLOSE' : 'DETAILS'}</span>
                      </button>
                    </div>
                  </div>

                  {/* ── Expanded Section (Location, Products, Update Dropdown) ── */}
                  {isExpanded && (
                    <div
                      className="space-y-3.5 pt-3.5 border-t border-slate-100/80"
                      onClick={(e) => e.stopPropagation()} // Prevent card closing when interacting with dropdown
                    >
                      {/* ── Location Card ── */}
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 bg-slate-50 rounded-lg px-3 py-2 border border-slate-100/80">
                        <MapPin className="w-3.5 h-3.5 text-[#E8611A]/80 flex-shrink-0" />
                        <span className="truncate">{expandedAddresses.has(order.id) ? formatCompleteAddress(order) : getShortAddress(order)}</span>
                      </div>

                      {/* ── Products List ── */}
                      <div className="bg-slate-50/50 rounded-xl p-3 border border-slate-100/50">
                        <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-2">
                          Products · {order.products.reduce((acc, curr) => acc + (curr.quantity || 1), 0)} items
                        </div>
                        <div className={`space-y-1.5 ${order.products.length > 3 ? 'max-h-[88px] overflow-y-auto' : ''}`}>
                          {order.products.map((p, i) => (
                            <div key={i} className="flex items-center justify-between gap-2">
                              <span className="text-xs text-slate-700 flex-1 min-w-0 truncate font-medium">
                                {p.product_name || p.sku || 'Unnamed Product'}
                              </span>
                              <span className="text-[10px] font-bold text-[#E8611A] bg-orange-50 rounded-full px-2 py-0.5 flex-shrink-0">
                                ×{p.quantity || 1}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* ── Update Status Dropdown ── */}
                      <div className="pt-2.5 border-t border-slate-100/85">
                        <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1.5">Update Status</div>
                        <CustomDropdown
                          value={order.status}
                          onChange={(val) => updateOrderStatus(order.id, val)}
                          options={statusOptions}
                          disabled={updatingStatus === order.id}
                          isSmall={true}
                        />
                        {updatingStatus === order.id && (
                          <div className="text-xs text-orange-500 flex items-center gap-1.5 mt-2 font-medium">
                            <RefreshCw className="w-3 h-3 animate-spin" />
                            <span>Updating status...</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          // DESKTOP VIEW - Redesigned Table Layout
          <div className="overflow-x-auto w-full max-w-full">
            <table className="w-full table-auto text-left border-collapse min-w-[900px]">
              <thead className="bg-[#E8611A] text-white">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-[13px] tracking-wide">Order Details</th>
                  <th className="px-4 py-3 text-left font-medium text-[13px] tracking-wide">Date</th>
                  <th className="px-4 py-3 text-left font-medium text-[13px] tracking-wide">Customer Info</th>
                  <th className="px-4 py-3 text-left font-medium text-[13px] tracking-wide">Customer Instagram</th>
                  <th className="px-4 py-3 text-left font-medium text-[13px] tracking-wide">Products</th>
                  <th className="px-4 py-3 text-left font-medium text-[13px] tracking-wide">Total Amount</th>
                  <th className="px-4 py-3 text-left font-medium text-[13px] tracking-wide">Status</th>
                  <th className="px-4 py-3 text-left font-medium text-[13px] tracking-wide">Location</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F0F0]">
                {orders.map((order, index) => (
                  <tr key={order.id} className={`h-[52px] border-b border-[#F0F0F0] ${index % 2 === 0 ? 'bg-white' : 'bg-[#FAFAFA]'}`}>
                    <td className="px-4 py-4 align-top">
                      <div className="space-y-1">
                        <div className="font-medium text-gray-900">{order.id}</div>
                        {order.billNo && <div className="text-xs text-gray-500">Bill: {order.billNo}</div>}
                        {order.trackingNumber && <div className="text-xs text-gray-500">Tracking: {order.trackingNumber}</div>}
                      </div>
                    </td>
                    <td className="px-4 py-4 align-top">
                      <div className="text-sm text-gray-900">{order.date}</div>
                    </td>
                    <td className="px-4 py-4 align-top">
                      <div className="space-y-1">
                        <div className="font-medium text-gray-900">{order.customer_name || 'N/A'}</div>
                        <div className="text-sm text-gray-600">{order.phoneNumber}</div>
                        {order.paymentStatus && <div className="text-xs text-gray-500">Payment: {order.paymentStatus}</div>}
                        {order.paymentMethod && <div className="text-xs text-gray-500">Method: {order.paymentMethod}</div>}
                      </div>
                    </td>
                    <td className="px-4 py-4 align-top">
                      <div className="space-y-1">
                        <div className="font-medium text-gray-900 flex items-center gap-1">
                          <Instagram className="w-4 h-4 text-[#E8611A] flex-shrink-0" />
                          {order.name || 'N/A'}
                        </div>
                        <div className="text-sm text-gray-600">@{order.username || 'N/A'}</div>
                      </div>
                    </td>

                    {/* ── Products cell: scrollable when > 2 items ── */}
                    <td className="px-4 py-4 align-top">
                      {order.products && order.products.length > 0 ? (
                        <div
                          className={`space-y-2 pr-1 ${order.products.length > 2
                            ? 'max-h-[120px] overflow-y-auto scrollbar-thin scrollbar-thumb-orange-300 scrollbar-track-gray-100'
                            : ''
                            }`}
                        >
                          {order.products.map((product, idx) => (
                            <div key={idx} className="text-sm">
                              <div className="font-medium text-gray-700 truncate max-w-[200px]">
                                {typeof product.product_name === 'string'
                                  ? product.product_name
                                  : typeof product.sku === 'string' ? product.sku : 'Unnamed Product'}
                              </div>
                              <div className="text-xs text-gray-500">
                                Qty: {product.quantity || 1}
                                <span className="ml-2">₹{formatPrice(product.price)}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="text-gray-400 text-sm">No products</span>
                      )}
                      {order.products && order.products.length > 2 && (
                        <div className="mt-1 text-xs text-orange-500 font-medium">
                          {order.products.length} items · scroll to see all
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-4 align-top">
                      <div className="font-semibold text-gray-900 whitespace-nowrap">
                        ₹{formatPrice(order.totalAmount) || '0.00'}
                      </div>
                    </td>
                    <td className="px-4 py-4 align-top">
                      <div className="space-y-2">
                        <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap ${getStatusBadgeColor(order.status)}`}>
                          {order.status}
                        </span>
                        <select
                          value={order.status}
                          onChange={(e) => updateOrderStatus(order.id, e.target.value)}
                          disabled={updatingStatus === order.id}
                          className={`w-full text-xs border border-[#E0E0E0] rounded px-2 py-1.5 focus:border-[#E8611A] focus:ring-2 focus:ring-[#E8611A]/10 outline-none transition ${updatingStatus === order.id ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                            }`}
                        >
                          {statusOptions.map(status => (
                            <option key={status} value={status}>{status}</option>
                          ))}
                        </select>
                        {updatingStatus === order.id && (
                          <div className="text-xs text-orange-600 font-medium flex items-center gap-1">
                            <RefreshCw className="w-3 h-3 animate-spin" />
                            Updating...
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-4 align-top">
                      <div className="space-y-2 max-w-[200px]">
                        <div className="text-sm text-gray-900 break-words">
                          {expandedAddresses.has(order.id) ? formatCompleteAddress(order) : getShortAddress(order)}
                        </div>
                        <button
                          onClick={() => toggleAddressExpansion(order.id)}
                          className="text-xs text-orange-600 hover:text-orange-800 font-medium transition-colors"
                        >
                          {expandedAddresses.has(order.id) ? 'Show Less' : 'Show Full Address'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && !loading && (
          <div className="bg-gray-50 px-3 md:px-6 py-3 md:py-4 border-t border-gray-200 sm:rounded-b-lg w-full box-border">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 md:gap-4 w-full">
              <div className="text-xs md:text-sm text-gray-700 text-center sm:text-left">
                Showing {Math.min((currentPage - 1) * itemsPerPage + 1, totalOrders)} to{' '}
                {Math.min(currentPage * itemsPerPage, totalOrders)} of{' '}
                {totalOrders.toLocaleString()} results
              </div>
              <div className="flex items-center justify-center gap-1.5 md:gap-2 flex-wrap w-full sm:w-auto">
                <button onClick={() => setCurrentPage(1)} disabled={currentPage === 1 || loading}
                  className="px-2 md:px-3 py-1.5 md:py-2 text-xs md:text-sm font-medium text-gray-500 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
                  First
                </button>
                <button onClick={handlePrevPage} disabled={currentPage === 1 || loading}
                  className="flex items-center gap-1 px-2 md:px-3 py-1.5 md:py-2 text-xs md:text-sm font-medium text-gray-500 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
                  <ChevronLeft className="w-3 md:w-4 h-3 md:h-4" />
                  <span className="hidden sm:inline">Previous</span>
                </button>
                <div className="flex items-center gap-1">
                  {generatePageNumbers().map(pageNum => (
                    <button key={pageNum} onClick={() => handlePageClick(pageNum)} disabled={loading}
                      className={`px-2.5 md:px-3 py-1.5 md:py-2 text-xs md:text-sm font-medium rounded-md transition-colors ${pageNum === currentPage
                        ? 'bg-orange-600 text-white'
                        : 'text-gray-500 bg-white border border-gray-300 hover:bg-gray-50'
                        } disabled:opacity-50 disabled:cursor-not-allowed`}>
                      {pageNum}
                    </button>
                  ))}
                </div>
                <button onClick={handleNextPage} disabled={currentPage === totalPages || loading}
                  className="flex items-center gap-1 px-2 md:px-3 py-1.5 md:py-2 text-xs md:text-sm font-medium text-gray-500 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
                  <span className="hidden sm:inline">Next</span>
                  <ChevronRight className="w-3 md:w-4 h-3 md:h-4" />
                </button>
                <button onClick={() => setCurrentPage(totalPages)} disabled={currentPage === totalPages || loading}
                  className="px-2 md:px-3 py-1.5 md:py-2 text-xs md:text-sm font-medium text-gray-500 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">

                  Last
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default OrderManagement;