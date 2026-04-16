import { useState, FormEvent, useEffect } from 'react';
import { Plus, Minus, Save, Link as LinkIcon, Image, RefreshCw, AlertCircle } from 'lucide-react';
import axios from 'axios';
import Swal from 'sweetalert2';
import ImageUploadField from '../components/ImageUploadField';

interface ProductType { title: string; payload: string; }
interface ProductUnit { unit: string; price: string; weight?: string; imageUrl?: string; sku?: string; }
interface ProductColor { color: string; price: string; imageUrl?: string; }

interface ProductDetailsTemplateProps { productName?: string; initialData?: ProductDetail; }

interface ProductDetail {
  productName: string; productType: string; productDescription: string;
  units: ProductUnit[]; colors: ProductColor[]; websiteLink: string;
  sku?: string; productPhoto: File | null; productPhotoUrl?: string;
  productPhotoPreview: string; isExternalImage?: boolean;
}

const ProductDetailsTemplate: React.FC<ProductDetailsTemplateProps> = ({ initialData }) => {
  const [products, setProducts] = useState<ProductDetail[]>([
    initialData || {
      productName: '', productType: '', productDescription: '', sku: '',
      units: [{ unit: '', price: '', weight: '', imageUrl: '' }],
      colors: [{ color: '', price: '', imageUrl: '' }],
      websiteLink: '', productPhoto: null, productPhotoPreview: '', productPhotoUrl: '', isExternalImage: false
    }
  ]);

  const [productTypes, setProductTypes] = useState<ProductType[]>([]);
  const [loadingTypes, setLoadingTypes] = useState(true);
  const [typesFetchError, setTypesFetchError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);

  const fetchProductTypes = async () => {
    setLoadingTypes(true);
    try {
      const tenentId = localStorage.getItem('tenentid');
      // ✅ FIXED: relative URL
      const response = await axios.post('/api/templatesroute/Product-type-list', { tenentId });
      if (response.data && response.data.success) setProductTypes(response.data.data);
    } catch (error: any) { setTypesFetchError('Error loading types'); } finally { setLoadingTypes(false); }
  };

  useEffect(() => { fetchProductTypes(); }, []);

  const handleProductTypeClick = () => { if (productTypes.length === 0) fetchProductTypes(); };
  const addProduct = () => setProducts([...products, { productName: '', productType: '', productDescription: '', sku: '', units: [{ unit: '', price: '', weight: '', imageUrl: '' }], colors: [{ color: '', price: '', imageUrl: '' }], websiteLink: '', productPhoto: null, productPhotoPreview: '', productPhotoUrl: '', isExternalImage: false }]);
  const removeProduct = (idx: number) => { if (products.length > 1) setProducts(products.filter((_, i) => i !== idx)); };
  const addUnit = (pIdx: number) => { const newP = [...products]; newP[pIdx].units.push({ unit: '', price: '', weight: '', imageUrl: '' }); setProducts(newP); };
  const removeUnit = (pIdx: number, uIdx: number) => { if (products[pIdx].units.length > 1) { const newP = [...products]; newP[pIdx].units = newP[pIdx].units.filter((_, i) => i !== uIdx); setProducts(newP); } };
  const addColor = (pIdx: number) => { const newP = [...products]; newP[pIdx].colors.push({ color: '', price: '', imageUrl: '' }); setProducts(newP); };
  const removeColor = (pIdx: number, cIdx: number) => { if (products[pIdx].colors.length > 1) { const newP = [...products]; newP[pIdx].colors = newP[pIdx].colors.filter((_, i) => i !== cIdx); setProducts(newP); } };
  
  const updateProduct = (pIdx: number, field: keyof ProductDetail, val: any) => { const newP = [...products]; newP[pIdx] = { ...newP[pIdx], [field]: val }; setProducts(newP); };
  const updateUnit = (pIdx: number, uIdx: number, field: keyof ProductUnit, val: string) => { const newP = [...products]; newP[pIdx].units[uIdx] = { ...newP[pIdx].units[uIdx], [field]: val }; setProducts(newP); };
  const updateColor = (pIdx: number, cIdx: number, field: keyof ProductColor, val: string) => { const newP = [...products]; newP[pIdx].colors[cIdx] = { ...newP[pIdx].colors[cIdx], [field]: val }; setProducts(newP); };

  const handlePhotoChange = (pIdx: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const newP = [...products];
      newP[pIdx].productPhoto = file;
      newP[pIdx].productPhotoPreview = URL.createObjectURL(file);
      setProducts(newP);
    }
  };

  const handleImageUrlInput = (pIdx: number, url: string) => {
    const newP = [...products];
    newP[pIdx].productPhotoUrl = url;
    newP[pIdx].productPhotoPreview = url;
    setProducts(newP);
  };

  const validateProducts = () => {
    const errs: string[] = [];
    products.forEach((p, i) => {
      if (!p.productName.trim()) errs.push(`Product ${i+1}: Name required`);
      if (!p.productType) errs.push(`Product ${i+1}: Type required`);
      if (!p.productPhotoUrl && !p.productPhotoPreview) errs.push(`Product ${i+1}: Photo required`);
    });
    return { isValid: errs.length === 0, errs };
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const val = validateProducts();
    if (!val.isValid) { Swal.fire("Error", val.errs.join('\n'), "error"); return; }
    setIsSubmitting(true);
    try {
      const tenentId = localStorage.getItem('tenentid');
      // ✅ FIXED: relative URL
      const response = await axios.post('/api/templatesroute/product-details', 
        { tenentId, products },
        { headers: { 'Content-Type': 'application/json' } }
      );
      if (response.data.success) Swal.fire("Success", "Saved successfully!", "success");
    } catch (err: any) { 
      console.error(err);
      Swal.fire("Error", "Server failed to save. Check inputs.", "error"); 
    } finally { setIsSubmitting(false); }
  };

  const handleUpdate = async () => {
    const val = validateProducts();
    if (!val.isValid) return;
    setIsUpdating(true);
    try {
      const tenentId = localStorage.getItem('tenentid');
      // ✅ FIXED: relative URL
      await axios.post('/api/templatesroute/product-details/update', 
        { tenentId, products },
        { headers: { 'Content-Type': 'application/json' } }
      );
      Swal.fire("Success", "Updated successfully!", "success");
    } catch (err: any) { Swal.fire("Error", "Update failed.", "error"); } finally { setIsUpdating(false); }
  };

  return (
    <div className="min-h-screen bg-gray-100 py-8 px-4 pb-36 w-full">
      <div className="max-w-4xl mx-auto">
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="bg-white rounded-lg shadow-md p-6 border border-orange-100">
            <div className="flex justify-between items-center border-b border-orange-100 pb-4 mb-4 gap-3">
              <h2 className="text-xl md:text-2xl font-bold text-gray-800">Product Details</h2>
              <button type="button" onClick={addProduct} className="px-3 py-1.5 bg-orange-600 text-white rounded-md flex items-center gap-2"><Plus size={16} /> Add Product</button>
            </div>

            {products.map((product, pIdx) => (
              <div key={pIdx} className="space-y-4 p-5 bg-white border border-orange-100 rounded-lg mb-6 shadow-sm">
                <div className="flex justify-between items-center">
                  <h3 className="font-semibold text-gray-800 text-lg">Product {pIdx + 1}</h3>
                  {products.length > 1 && <button type="button" onClick={() => removeProduct(pIdx)} className="text-gray-400 hover:text-orange-600 transition-colors"><Minus size={18} /></button>}
                </div>

                <div className="grid grid-cols-1 gap-4">
                  <input required value={product.productName} onChange={(e) => updateProduct(pIdx, 'productName', e.target.value)} placeholder="Product Name *" className="w-full px-3 py-2 border rounded-md outline-none focus:ring-2 focus:ring-orange-500" />
                  <div>
                    <label className="block text-sm font-medium mb-1 text-gray-700">Product Type * {loadingTypes && <RefreshCw size={12} className="animate-spin inline ml-1 text-orange-500" />}</label>
                    <select required value={product.productType} onChange={(e) => updateProduct(pIdx, 'productType', e.target.value)} onClick={handleProductTypeClick} className="w-full px-3 py-2 border rounded-md outline-none bg-white">
                      <option value="">Select type</option>
                      {productTypes.map((t, i) => <option key={i} value={t.title}>{t.title}</option>)}
                    </select>
                  </div>
                  <textarea value={product.productDescription} onChange={(e) => updateProduct(pIdx, 'productDescription', e.target.value)} placeholder="Description" rows={3} className="w-full px-3 py-2 border rounded-md outline-none" />
                  <input value={product.sku || ''} onChange={(e) => updateProduct(pIdx, 'sku', e.target.value)} placeholder="SKU" className="w-full px-3 py-2 border rounded-md outline-none" />
                  <div className="relative"><input type="url" value={product.websiteLink} onChange={(e) => updateProduct(pIdx, 'websiteLink', e.target.value)} placeholder="Website Link" className="w-full pl-9 py-2 border rounded-md outline-none" /><LinkIcon className="absolute left-3 top-2.5 text-orange-400" size={16} /></div>
                </div>

                <div className="space-y-3">
                  <div className="flex justify-between items-center font-medium text-gray-700">Units & Prices * <button type="button" onClick={() => addUnit(pIdx)} className="text-orange-500 hover:bg-orange-50 p-1 rounded-full"><Plus size={16} /></button></div>
                  {product.units.map((unit, uIdx) => (
                    <div key={uIdx} className="p-3 border rounded-lg bg-gray-50 space-y-2">
                      <div className="flex gap-2">
                        <input required placeholder="Size" value={unit.unit} onChange={(e) => updateUnit(pIdx, uIdx, 'unit', e.target.value)} className="flex-1 p-2 border rounded text-sm bg-white" />
                        <input required placeholder="Price" value={unit.price} onChange={(e) => updateUnit(pIdx, uIdx, 'price', e.target.value)} className="flex-1 p-2 border rounded text-sm bg-white" />
                        {product.units.length > 1 && <button type="button" onClick={() => removeUnit(pIdx, uIdx)} className="text-red-400"><Minus size={16} /></button>}
                      </div>
                      <input placeholder="Weight (optional)" value={unit.weight || ''} onChange={(e) => updateUnit(pIdx, uIdx, 'weight', e.target.value)} className="w-full p-2 border rounded text-sm bg-white" />
                      <ImageUploadField value={unit.imageUrl || ''} onChange={(url) => updateUnit(pIdx, uIdx, 'imageUrl', url)} placeholder="Unit Link" />
                    </div>
                  ))}
                </div>

                <div className="space-y-3">
                  <div className="flex justify-between items-center font-medium text-gray-700">Colors (Optional) <button type="button" onClick={() => addColor(pIdx)} className="text-orange-500 hover:bg-orange-50 p-1 rounded-full"><Plus size={16} /></button></div>
                  {product.colors.map((color, cIdx) => (
                    <div key={cIdx} className="p-3 border rounded-lg bg-gray-50 space-y-2">
                      <div className="flex gap-2">
                        <input placeholder="Color" value={color.color} onChange={(e) => updateColor(pIdx, cIdx, 'color', e.target.value)} className="flex-1 p-2 border rounded text-sm bg-white" />
                        <input placeholder="Price" value={color.price} onChange={(e) => updateColor(pIdx, cIdx, 'price', e.target.value)} className="flex-1 p-2 border rounded text-sm bg-white" />
                        {product.colors.length > 1 && <button type="button" onClick={() => removeColor(pIdx, cIdx)} className="text-red-400"><Minus size={16} /></button>}
                      </div>
                      <ImageUploadField value={color.imageUrl || ''} onChange={(url) => updateColor(pIdx, cIdx, 'imageUrl', url)} placeholder="Color Link" />
                    </div>
                  ))}
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2 text-gray-700">Main Product Photo *</label>
                  <div className="flex flex-col md:flex-row gap-4">
                    <label className="cursor-pointer group">
                      {product.productPhotoPreview ? <img src={product.productPhotoPreview} className="w-24 h-24 object-cover rounded-lg border-2 border-orange-200 group-hover:border-orange-400" alt="Main" /> : <div className="w-24 h-24 border-2 border-dashed border-orange-200 rounded-md flex items-center justify-center bg-orange-50 text-orange-400 group-hover:bg-orange-100"><Image size={24} /></div>}
                      <input type="file" accept="image/*" onChange={(e) => handlePhotoChange(pIdx, e)} className="hidden" />
                    </label>
                    <ImageUploadField value={product.productPhotoUrl || ''} onChange={(url) => handleImageUrlInput(pIdx, url)} placeholder="Generate main link" />
                  </div>
                </div>
              </div>
            ))}

            <div className="flex flex-col gap-3 pt-4">
              <button type="submit" disabled={isSubmitting || isUpdating} className="w-full py-3 bg-orange-600 text-white rounded-lg font-bold flex items-center justify-center gap-2 transition-all hover:bg-orange-700 shadow-md">
                {isSubmitting ? <RefreshCw className="animate-spin" /> : <Save size={16} />} Save Product Details
              </button>
              <button type="button" onClick={handleUpdate} disabled={isSubmitting || isUpdating} className="w-full py-3 bg-gray-200 text-gray-800 rounded-lg font-bold flex items-center justify-center gap-2 transition-all hover:bg-gray-300 shadow-sm">
                {isUpdating ? <RefreshCw className="animate-spin" /> : <Save size={16} />} Update Product Details
              </button>
            </div>
          </div>
        </form>
      </div>
      {typesFetchError && <p className="text-red-500 text-center mt-4"><AlertCircle size={12} className="inline mr-1" />{typesFetchError}</p>}
    </div>
  );
};

export default ProductDetailsTemplate;
