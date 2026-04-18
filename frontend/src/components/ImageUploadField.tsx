import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Image as ImageIcon,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import axios from 'axios';

interface Props {
  value: string;
  onChange: (url: string) => void;
  placeholder?: string;
}

const ImageUploadField: React.FC<Props> = ({ value, onChange, placeholder }) => {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setError(null);

    const formData = new FormData();
    formData.append('image', file);

    try {
      const response = await axios.post('/api/uploadmedia/product-image', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
          'ngrok-skip-browser-warning': 'true',
        },
      });

      if (response.data.imageUrl) {
        onChange(response.data.imageUrl);
      } else {
        throw new Error('No URL returned from server');
      }
    } catch (err) {
      console.error('Upload Error:', err);
      setError('Upload failed. Check server console.');
      setTimeout(() => setError(null), 3000);
    } finally {
      setUploading(false);
    }
  };

  const copyToClipboard = () => {
    if (!value) return;

    navigator.clipboard.writeText(value);
    alert('Link copied!');
  };

  return (
    <div className="w-full mt-1">
      <div
        className={`relative flex items-center gap-3 rounded-xl border-2 border-dashed p-2 transition-all duration-300 ${
          value ? 'border-green-200 bg-green-50/30' : 'border-gray-200 bg-white hover:border-orange-300'
        }`}
      >
        <div
          className={`flex h-12 w-12 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg border shadow-sm ${
            value ? 'border-green-300' : 'border-gray-100 bg-gray-50'
          }`}
        >
          {value ? (
            <img src={value} alt="Preview" className="h-full w-full object-cover" />
          ) : (
            <ImageIcon className="h-6 w-6 text-gray-300" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          {uploading ? (
            <div className="flex items-center text-xs font-bold text-orange-500 animate-pulse">
              <Loader2 className="mr-1.5 h-3 w-3 animate-spin" />
              GENERATING SECURE LINK...
            </div>
          ) : error ? (
            <div className="flex items-center text-[10px] font-bold text-red-500">
              <AlertCircle className="mr-1 h-3 w-3" />
              {error}
            </div>
          ) : (
            <div className="flex flex-col">
              <span
                className={`text-[10px] font-bold uppercase tracking-wider ${
                  value ? 'text-green-600' : 'text-gray-400'
                }`}
              >
                {value ? 'Link Active' : 'Cloudinary Storage'}
              </span>
              <input
                type="text"
                readOnly
                value={value}
                placeholder={placeholder || 'Click upload to generate link...'}
                className="w-full truncate border-none bg-transparent p-0 text-[11px] italic text-gray-500 focus:ring-0"
              />
            </div>
          )}
        </div>

        <div className="flex items-center gap-1">
          {value && !uploading && (
            <>
              <button
                type="button"
                onClick={copyToClipboard}
                className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-blue-50 hover:text-blue-500"
                title="Copy Link"
              >
                <Copy size={14} />
              </button>
              <button
                type="button"
                onClick={() => onChange('')}
                className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-red-50 hover:text-red-500"
                title="Remove"
              >
                <X size={14} />
              </button>
            </>
          )}

          <label
            className={`flex cursor-pointer items-center gap-2 rounded-lg p-2.5 shadow-sm transition-all ${
              value ? 'bg-green-500 text-white hover:bg-green-600' : 'bg-orange-500 text-white hover:bg-orange-600'
            }`}
          >
            {value ? <Check size={16} /> : <Upload size={16} />}
            <input
              type="file"
              className="hidden"
              accept="image/*"
              onChange={handleFileChange}
              disabled={uploading}
            />
          </label>
        </div>
      </div>
    </div>
  );
};

export default ImageUploadField;

