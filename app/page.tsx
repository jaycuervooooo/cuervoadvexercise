'use client';

import React, { useState, useEffect, FormEvent } from 'react';

// Define the data structure for type safety
interface Record {
    id: number;
    name: string;
    created_at: string; // ISO 8601 format from MySQL
}

// --- Exponential Backoff Utility for Resilient API Calls ---
const MAX_RETRIES = 3;
const initialDelay = 1000;

const executeWithBackoff = async (apiCall: () => Promise<Response>, maxRetries = MAX_RETRIES) => {
    let lastError: unknown = null;
    for (let attempt = 0; attempt < maxRetries; attempt++) {
        try {
            const response = await apiCall();
            if (response.status === 429) { // Too Many Requests
                throw new Error('Rate limit exceeded');
            }
            return response;
        } catch (err) {
            lastError = err;
            if (attempt < maxRetries - 1) {
                const delay = initialDelay * Math.pow(2, attempt) + Math.random() * 500;
                // Console logging removed from final implementation to avoid noise during retries
                await new Promise(resolve => setTimeout(resolve, delay));
            }
        }
    }
    throw lastError; // Re-throw the last error after all retries fail
};
// --- End Backoff Utility ---


// Custom component for the spinner, since the old loader class was custom CSS
const LoadingSpinner = () => (
    <div className="flex justify-center items-center py-4">
        <svg className="animate-spin h-6 w-6 text-indigo-500" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
    </div>
);


export default function RecordManagerPage() {
    const [records, setRecords] = useState<Record[]>([]);
    const [newName, setNewName] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [isPosting, setIsPosting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const fetchRecords = async () => {
        setIsLoading(true);
        setError(null);
        try {
            const response = await executeWithBackoff(() => fetch('/api/records', { method: 'GET' }));
            const text = await response.text();
            
            if (!response.ok) {
                let errorMsg = `HTTP ${response.status}`;
                try {
                    const errorData = JSON.parse(text);
                    errorMsg = errorData.error || errorMsg;
                } catch {
                    errorMsg = text.substring(0, 100) || errorMsg;
                }
                setError(`Server GET Error: ${errorMsg}`);
                return;
            }

            if (!text) {
                setRecords([]);
                return;
            }

            try {
                const data: Record[] = JSON.parse(text);
                setRecords(Array.isArray(data) ? data : []);
            } catch (parseError) {
                setError(`Invalid JSON response: ${parseError}`);
            }
        } catch (err: unknown) {
            const errorMessage = err instanceof Error ? err.message : 'Unknown error occurred';
            setError(`Error fetching data: ${errorMessage}`);
        } finally {
            setIsLoading(false);
        }
    };

    // Fetch records when the component mounts
    useEffect(() => {
        fetchRecords();
    }, []);

    const handlePost = async (e: FormEvent) => {
        e.preventDefault();
        
        const trimmedName = newName.trim();
        if (!trimmedName) {
            setError("Name cannot be empty.");
            return;
        }

        setIsPosting(true);
        setError(null);

        try {
            const response = await executeWithBackoff(() => fetch('/api/records', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ name: trimmedName }),
            }));

            const text = await response.text();
            
            if (!response.ok) {
                let errorMsg = `HTTP ${response.status}`;
                try {
                    const errorData = JSON.parse(text);
                    errorMsg = errorData.error || errorMsg; 
                } catch (parseError) {
                    errorMsg = text.substring(0, 200) || errorMsg;
                }
                throw new Error(errorMsg);
            }
            
            setNewName(''); // Clear input
            await fetchRecords(); 

        } catch (err: unknown) {
            const errorMessage = err instanceof Error ? err.message : 'Unknown error occurred';
            setError(`Error posting data: ${errorMessage}`);
        } finally {
            setIsPosting(false);
        }
    };

    return (
        <div className="min-h-screen bg-gray-50 flex flex-col items-center p-4 sm:p-8 font-sans">
            <div className="w-full max-w-xl mx-auto"> {/* Replaced .container */}
                <h1 className="text-3xl font-extrabold mb-2 text-center text-gray-800">
                    MySQL Record Manager
                </h1>
                <p className="text-center text-lg text-gray-500 mb-6"> {/* Replaced .text-subtle */}
                    Frontend (`page.tsx`) talking to Next.js API Routes (`route.ts`).
                </p>

                {/* -------------------------------------- */}
                {/* 1. POST (Insert) Section */}
                {/* -------------------------------------- */}
                <div className="bg-white rounded-xl shadow-lg p-6 mb-6 border border-gray-200"> {/* Replaced .card */}
                    <h2 className="text-2xl font-bold mb-4 text-gray-700">
                        Insert New Record (POST)
                    </h2>
                    <form onSubmit={handlePost}>
                        <div className="flex flex-col sm:flex-row gap-4"> {/* Replaced .form-group */}
                            <input
                                type="text"
                                value={newName}
                                onChange={(e) => setNewName(e.target.value)}
                                placeholder="Enter record name (e.g., Jane Doe)"
                                className="p-3 border-2 border-gray-300 rounded-lg transition-all focus:border-indigo-600 focus:ring focus:ring-indigo-200 focus:ring-opacity-50 flex-grow"
                                disabled={isPosting}
                                required
                            />
                            <button
                                type="submit"
                                className="bg-indigo-700 text-white p-3 rounded-lg font-semibold transition duration-150 hover:bg-indigo-800 disabled:bg-indigo-400 disabled:cursor-not-allowed"
                                disabled={isPosting || !newName.trim()}
                            >
                                {isPosting ? 'Inserting...' : 'POST Data'}
                            </button>
                        </div>
                    </form>
                    {error && (
                        <div className="text-sm mt-3 p-3 bg-red-50 border border-red-200 rounded-lg">
                            <strong className="text-red-600">Error:</strong> 
                            <span className="text-red-700 ml-2 break-all">{error}</span>
                        </div>
                    )}
                </div>

                {/* -------------------------------------- */}
                {/* 2. GET (Retrieve) Section */}
                {/* -------------------------------------- */}
                <div className="bg-white rounded-xl shadow-lg p-6 mb-6 border border-gray-200"> {/* Replaced .card */}
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-4">
                        <h2 className="text-2xl font-bold text-gray-700 mb-2 sm:mb-0">
                            All Records (GET)
                        </h2>
                        <button
                            onClick={fetchRecords}
                            className="bg-emerald-500 text-white p-2 rounded-lg font-medium transition duration-150 hover:bg-emerald-600 disabled:bg-emerald-300 disabled:cursor-not-allowed"
                            disabled={isLoading || isPosting}
                        >
                            {isLoading ? 'Loading...' : 'Refresh Records'}
                        </button>
                    </div>

                    {(isLoading && records.length === 0) && <LoadingSpinner />}
                    
                    {!isLoading && records.length === 0 && (
                        <p className="text-gray-500 p-3 bg-gray-100 rounded-lg text-center"> {/* Replaced .text-subtle and .bg-light */}
                            No records found. Post a new record above to get started.
                        </p>
                    )}

                    {!isLoading && records.length > 0 && (
                        <div className="mt-4 border border-gray-200 rounded-lg divide-y divide-gray-100 overflow-hidden">
                            {records.map((record) => (
                                <div key={record.id} className="p-3 flex flex-col sm:flex-row justify-between items-start sm:items-center bg-white hover:bg-gray-50 transition duration-150">
                                    <span className="font-semibold text-gray-800 break-all mb-1 sm:mb-0">
                                        {record.name}
                                    </span>
                                    <div className="text-gray-500 text-xs sm:text-sm flex-shrink-0">
                                        <span className="hidden sm:inline">ID: {record.id} | </span>
                                        Created: {new Date(record.created_at).toLocaleDateString()} {new Date(record.created_at).toLocaleTimeString()}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}