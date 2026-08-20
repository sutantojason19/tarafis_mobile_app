/**
 * Form2Screen (Sales Visit Non Faskes)
 * -----------------------------------
 * Screen for creating a "Sales Visit Non Faskes" form.
 *
 * Responsibilities:
 *  - Collect basic visit data: sales name, region, location/hospital, address,
 *    coordinates (GPS), visit purpose, documentation image, and notes.
 *  - Lookup hospitals by region (cached per-region to reduce network calls).
 *  - Build and POST a multipart/form-data payload to the backend.
 *  - Keep the footer submit button hidden while keyboard or dropdown modal is open.
 *
 * Important implementation notes:
 *  - API base URL is read from `API_URL` (.env). This file normalizes the URL to
 *    avoid double-slash issues.
 *  - Axios is used for HTTP requests; AbortController is used to cancel inflight region lookups.
 *  - Replace AsyncStorage user_id usage with a proper auth state in production.
 *
 * Bugfix included:
 *  - The previous code referenced an undefined `host` variable when composing the POST URL.
 *    This implementation uses a normalized `API_URL` with an optional local fallback if needed.
 */
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { View, StyleSheet, Keyboard, KeyboardAvoidingView, Platform, Text, TouchableOpacity, ActivityIndicator, TouchableWithoutFeedback, ImageBackground, Alert } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import FormHeader from '../../components/FormHeader';
import InputBox from '../../components/InputBox';
import CoordinateInput from '../../components/CoordinateInput';
import DropdownPicker from '../../components/DropdownPicker';
import CameraInput from '../../components/CameraInput';
import Footer from '../../components/Footer';
import SearchBar from '../../components/SearchBar';
import { nama_sales, regions } from "../../data/appData";
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import API_BASE from '../../config/api';
import formBg from '../../assets/form_bg.png';
import DraftInfoBox from '../../components/DraftInfoBox';

 // const dummyData = {
  //   id: 146,
  //   visit_id: "146",
  //   visit_type: "sales",

  //   visit_purpose: "Presentation",
  //   sales_name: "Axel",
  //   region: "jakarta",

  //   location_name: "RS. Fatmawati",
  //   location_address: "Jl. RS. Fatmawati Raya",

  //   latitude: -6.2925,
  //   longitude: 106.7942,

  //   note: "Met with procurement team and discussed product pricing.",

  //   photos: [
  //     {
  //       id: 1,
  //       visit_id: 124,
  //       form_type: 'sales',
  //       photo_type: 'visit_documentation',
  //       s3_key:
  //         'visit_photos/sales/124/visit_documentation/1779345979910-15fb0b6f-40aa-4a6e-8605-8e18adf44065-C33804D2-15B7-4026-B77F-857834719E4A.jpg',
  //       original_name:
  //         'C33804D2-15B7-4026-B77F-857834719E4A.jpg',
  //       mime_type: 'image/jpeg',
  //       file_size: 350738,
  //       created_at: '2026-05-21T13:46:20.000Z',
  //     },
  //   ],
  // };


/**
 * Height of the form header. Exported so other components/layouts can align with it.
 */
export const HEADER_HEIGHT = 180;

export default function Form2Screen({ navigation, route }) {
  

  /* -------------------------
   * Local UI state
   * ------------------------- */
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [namaSales, setNamaSales] = useState('');   // sales picker value
  const [region, setRegion] = useState('');         // selected region string
  const [lokasi, setLokasi] = useState('');         // selected hospital name/value
  const [alamat, setAlamat] = useState('');         // address text
  const [tujuan, setTujuanKunjungan] = useState(''); // purpose text
  const [dokumentasi, setDok] = useState('');       // image asset object
  const [coords, setCoords] = useState('');         // coordinate string
  const [note, setNote] = useState('');             // notes
  const [hospitals, setHospitals] = useState([]);   // fetched hospitals
  const [loading, setLoading] = useState(false);    // loading state for hospital lookup
  const [error, setError] = useState(null);         // error message for hospital lookup
  const [isDraft, setIsDraft] = useState(false);
  const [saving, setSaving] = useState(false);          // save the 
  const [loadingImages, setLoadingImages] = useState(false); 

  const [resolvedImageUrls, setResolvedImageUrls] = useState({});
  
  const isEdit = route?.params?.isEdit ?? false;
  const formId = route?.params?.visitId;
  const visitData = route?.params?.visitData;

  const originalFormRef = useRef(null);

  const getSalesDetail = async () => {
    if (!isEdit || !formId) return;

    try {
      const url = `${API_BASE}/api/visits/sales/${formId}`;
      const token = await AsyncStorage.getItem('token');


      const response = await axios.get(url, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const mergedData = {
        ...visitData,
        ...response.data,
      };

      await populateForm(mergedData);

    } catch (error) {
      console.error(
        'error getting sales detail:',
        error?.response?.data || error.message
      );
    }
  };

 const resolveExistingImages = useCallback(
     async obj => {
       if (!Array.isArray(obj?.photos) || obj.photos.length === 0) {
         setResolvedImageUrls({});
         return [];
       }
 
       setLoadingImages(true);
 
       try {
         const nextImageUrls = {};
         const resolvedPhotos = [];
 
         for (const photo of obj.photos) {
           if (!photo?.s3_key) continue;
 
           const signedUrl = await getSignedImageUrl(photo.s3_key);
 
           if (!signedUrl) continue;
 
           nextImageUrls[photo.id] = signedUrl;
 
           resolvedPhotos.push({
             ...photo,
 
             // CameraInput/upload functions expect `uri`.
             uri: signedUrl,
 
             // Marks this as an existing database photo.
             isExisting: true,
 
             // Ensures it is not treated as newly uploaded.
             __new: false,
           });
         }
 
         setResolvedImageUrls(nextImageUrls);
 
         return resolvedPhotos;
       } catch (err) {
         console.error(
           'resolveExistingImages failed:',
           err?.message || err
         );
 
         setResolvedImageUrls({});
         return [];
       } finally {
         setLoadingImages(false);
       }
     },
     [getSignedImageUrl]
   );

  const getSignedImageUrl = useCallback(
    async (key) => {
      try {
        const token = await AsyncStorage.getItem('token');

        const response = await fetch(
          `${API_BASE}/api/uploads/image?key=${encodeURIComponent(key)}`,
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        let json = null;
        try {
          json = await response.json();
        } catch (e) {}

        if (!response.ok) {
          throw new Error(json?.message || `Failed to get signed image URL (${response.status})`);
        }

        return json?.imageUrl || null;
      } catch (error) {
        console.error('getSignedImageUrl error:', error?.message || error);
        return null;
      }
    },
    [API_BASE]
  );

  const formatCoords = (lat, lng) => {
    if (lat == null || lng == null) return '';
    return `${lat}, ${lng}`;
  };

  
  const populateForm = async data => {

    setTujuanKunjungan(data.visit_purpose);

    setNamaSales(data.sales_name ?? '');
    setRegion(data.region ?? '');

    const lokasiValue = data.location_name ?? '';
    
    setLokasi(lokasiValue);
    setAlamat(data.location_address ?? '');
    setNote(data.note ?? '');
    resolveExistingImages(data ?? [])
    const dokValue = await resolveExistingImages(data);
    const documentationValue = dokValue[0] ?? null;
    setDok(documentationValue);
    setCoords(formatCoords(data.latitude, data.longitude) ?? '')

    originalFormRef.current = buildComparableForm({
      namaSales: data.sales_name ?? '',
      region: data.region ?? '',
      lokasi: lokasiValue,
      alamat: data.location_address ?? '',
      note: data.note ?? '',
      dok: documentationValue,
      coords: formatCoords(data.latitude, data.longitude) ?? '',
      tujuan
    });
  };

  const buildComparableForm = ({
  namaSales,
  region,
  lokasi,
  alamat,
  note,
  dok,
  coords,
  tujuan,
}) => {
  const parsedCoords = parseCoords(coords);

  return {
    sales_name: namaSales?.trim() ?? '',
    region: region ?? '',
    location_name:
      typeof lokasi === 'object'
        ? lokasi?.label ?? ''
        : lokasi ?? '',
    location_address: alamat?.trim() ?? '',
    note: note?.trim() ?? '',
    tujuan: tujuan?.trim() ?? '',

    documentation: dok
      ? {
          id: dok.id ?? null,
          s3_key: dok.s3_key ?? null,
          local_uri: dok.isExisting
            ? null
            : dok.uri ?? null,
        }
      : null,

    latitude: parsedCoords?.lat ?? null,
    longitude: parsedCoords?.lng ?? null,
  };
};
  
const hasUnsavedChanges = useMemo(() => {
    if (!isEdit || !originalFormRef.current) {
      return false;
    }

    const currentForm = buildComparableForm({
      namaSales,
      region,
      lokasi,
      alamat,
      note,
      dok: dokumentasi,
      coords,
      tujuan
    });

    return (
      JSON.stringify(currentForm) !==
      JSON.stringify(originalFormRef.current)
    );
  }, [
    isEdit,
    namaSales,
    region,
    lokasi,
    alamat,
    note,
    dokumentasi,
    coords,
    tujuan
  ]);


useEffect(() => {
  if (isEdit) {
    getSalesDetail();
  }
}, [isEdit, formId]);

const VISIT_FIELD_MAP = {
    note: 'note',
    is_draft: 'is_draft',
    latitude: 'latitude',
    longitude: 'longitude',
};
   
// left is variables in build comparable form
// right is backend var names  
  
const DETAIL_FIELD_MAP = {
    sales_name: 'sales_name',
    region: 'region',
    location_name: 'location_name',
    location_address: 'location_address',
    tujuan: 'visit_purpose'
};

const valuesAreEqual = (first, second) => {
  if (
    first !== null &&
    second !== null &&
    (typeof first === 'object' ||
      typeof second === 'object')
  ) {
    return JSON.stringify(first) === JSON.stringify(second);
  }

  return first === second;
};

const getMappedUpdates = ({
  current,
  original,
  fieldMap,
}) => {
  const updates = {};


  for (const [stateKey, apiKey] of Object.entries(fieldMap)) {
    const currentValue = current[stateKey];
    const originalValue = original[stateKey];

    if (!valuesAreEqual(currentValue, originalValue)) {
      updates[apiKey] = currentValue;
    }
  }

  return updates;
};

const toPhotoArray = value => {
  if (Array.isArray(value)) {
    return value.filter(Boolean);
  }

  return value ? [value] : [];
};

const buildPhotoSyncPayload = ({
  originalPhotos,
  currentPhotos,
  visitId,
  formType,
  defaultPhotoType,
}) => {
  const oldPhotos = toPhotoArray(originalPhotos);
  const newPhotosState = toPhotoArray(currentPhotos);

  const oldPhotoIds = new Set(
    oldPhotos
      .map(photo => photo?.id)
      .filter(id => id !== null && id !== undefined)
  );

  const currentExistingPhotoIds = new Set(
    newPhotosState
      .filter(photo => !photo?.__new)
      .map(photo => photo?.id)
      .filter(id => id !== null && id !== undefined)
  );

  const delete_photo_ids = [...oldPhotoIds].filter(
    id => !currentExistingPhotoIds.has(id)
  );

  const new_photos = newPhotosState
    .filter(photo => photo?.__new && photo?.s3_key)
    .map(photo => ({
      visit_id: Number(visitId),
      form_type: formType,
      photo_type:
        photo.photo_type ?? defaultPhotoType,
      s3_key: photo.s3_key,
      original_name:
        photo.original_name ??
        photo.originalName ??
        photo.fileName ??
        photo.name,
      mime_type:
        photo.mime_type ??
        photo.mimeType ??
        photo.type,
      file_size:
        photo.file_size ??
        photo.fileSize ??
        photo.size,
    }))
    .filter(photo => photo.s3_key && photo.photo_type);

  return {
    delete_photo_ids,
    new_photos,
  };
};

const patchJson = async (url, body, token) => {

  const resp = await fetch(url, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });

  let json = null;

  try {
    json = await resp.json();
  } catch (error) {
    throw error;
  }

  if (!resp.ok) {

    throw new Error(json?.message || `Request failed (${resp.status})`);
  }

  return json;
};

const updateForm = async ({ isDraft }) => {
  console.log('update called')
  try {
    if (!isEdit) {
      Alert.alert('Info', 'This form is read only.');
      return;
    }

    if (!formId) {
      Alert.alert('Error', 'Missing visit id.');
      return;
    }

    if (!originalFormRef.current) {
      Alert.alert(
        'Error',
        'Original form data is unavailable.'
      );
      return;
    }

    setSaving(true);

    const token = await AsyncStorage.getItem('token');

    if (!token) {
      throw new Error(
        'Authentication token is missing.'
      );
    }

    const currentForm = buildComparableForm({
      namaSales,
      region,
      lokasi,
      alamat,
      note,
      tujuan,
      dok: dokumentasi,
      coords,
    });

    const originalForm = originalFormRef.current;

    /*
     * Build updates using frontend state keys mapped
     * to backend database/API keys.
     */
    const visitUpdates = getMappedUpdates({
      current: currentForm,
      original: originalForm,
      fieldMap: VISIT_FIELD_MAP,
    });

    // console.log('========== UPDATE DEBUG ==========');
    // console.log('FORM ID:', formId);
    // console.log('RAW COORDS STATE:', coords);
    // console.log('CURRENT LAT:', currentForm.latitude);
    // console.log('CURRENT LNG:', currentForm.longitude);
    // console.log('ORIGINAL LAT:', originalForm.latitude);
    // console.log('ORIGINAL LNG:', originalForm.longitude);
    // console.log('CURRENT FORM:', currentForm);
    // console.log('ORIGINAL FORM:', originalForm);

    const detailUpdates = getMappedUpdates({
      current: currentForm,
      original: originalForm,
      fieldMap: DETAIL_FIELD_MAP,
    });

    
    // Coordinates are nested, so handle them separately.

    if (
      !valuesAreEqual(
        currentForm.coords?.latitude,
        originalForm.coords?.latitude
      )
    ) {
      visitUpdates.latitude =
        currentForm.coords?.latitude ?? null;
    }

    if (
      !valuesAreEqual(
        currentForm.coords?.longitude,
        originalForm.coords?.longitude
      )
    ) {
      visitUpdates.longitude =
        currentForm.coords?.longitude ?? null;
    }

    /*
     * Always send draft status to the sales detail endpoint.
     *
     * Convert it to 1/0 if the backend stores is_draft
     * as a numeric database value.
     */
    detailUpdates.is_draft = isDraft ? 1 : 0;
    visitUpdates.is_draft = isDraft ? 1 : 0;


    // Upload newly selected documentation first.
    const currentDocumentation = dokumentasi;

    // check if image is newly uploaded, new images have uri but no id and s3_key    
    const isNewDocumentation =
      Boolean(currentDocumentation?.uri) &&
      !currentDocumentation?.id &&
      !currentDocumentation?.s3_key;

    let uploadedDocumentation = currentDocumentation;

    try {
      if (isNewDocumentation) {
        const uploadResult = await uploadImageToS3({
          image: currentDocumentation,
          visitId: formId,
          formType: 'sales',
          photoType: 'visit_documentation',
        });

        if (!uploadResult) {
          throw new Error('Image upload returned no result.');
        }

        uploadedDocumentation = {
          ...currentDocumentation,
          id: null,
          __new: true,
          isExisting: false,
          photo_type: 'visit_documentation',
          s3_key: uploadResult.key,
          original_name: uploadResult.originalName,
          mime_type: uploadResult.mimeType,
          file_size: uploadResult.fileSize,
        };
      }
    } catch (uploadErr) {
      console.error(
        'FAILED AT uploadNewDocumentationImages:',
        uploadErr
      );

      Alert.alert(
        'Upload failed',
        uploadErr?.message ?? String(uploadErr)
      );

      return;
    }

    // Update fields belonging to the visits table.
    if (Object.keys(visitUpdates).length > 0) {
      await patchJson(
        `${API_BASE}/api/visits/${encodeURIComponent(
          formId
        )}/visit`,
        visitUpdates,
        token
      );
    }

    // console.log('updates to sales detail: ', detailUpdates)

    /*
     * This will always run because is_draft is always
     * included in detailUpdates.
     */
    await patchJson(
      `${API_BASE}/api/visits/${encodeURIComponent(
        formId
      )}/sales`,
      detailUpdates,
      token
    );

    
    // Determine which photos were added or removed.
    const rawPhotoPayload = buildPhotoSyncPayload({
      originalPhotos: originalForm.dok,
      currentPhotos: uploadedDocumentation,
      formId,
      formType: 'sales',
      defaultPhotoType: 'visit_documentation',
    });

    const hasPhotoChanges =
      rawPhotoPayload.delete_photo_ids.length > 0 ||
      rawPhotoPayload.new_photos.length > 0;

    if (hasPhotoChanges) {
      const userId =
        await AsyncStorage.getItem('user_id');

      if (!userId) {
        throw new Error('Missing user id.');
      }

      await patchJson(
        `${API_BASE}/api/visits/${encodeURIComponent(
          formId
        )}/photos`,
        {
          ...rawPhotoPayload,
          user_id: userId,
          form_type: 'sales',
        },
        token
      );
    }
    
    // Store uploaded image objects in the form state.
    setDok(uploadedDocumentation);

    /*
     * Rebuild the saved snapshot so unsaved-change
     * detection becomes false.
     */
    const savedForm = buildComparableForm({
      ...currentForm,
      dok: uploadedDocumentation,
    });

    originalFormRef.current = savedForm;

    await getSalesDetail()

    Alert.alert(
      'Success',
      isDraft
        ? 'Draft updated successfully.'
        : 'Form updated successfully.'
    );
  } catch (err) {
    console.error('Save failed:', err);
    console.error('Stack:', err?.stack);

    Alert.alert(
      'Save failed',
      err?.message ?? String(err)
    );
  } finally {
    setSaving(false);
  }
};

const onSubmitUpdate = () => updateForm({ isDraft: false });
const onSaveUpdate = () => updateForm({ isDraft: true });

  /* -------------------------
   * Caching + cancellation refs
   * ------------------------- */
  // cacheRef prevents refetching the same region repeatedly
  const cacheRef = useRef(new Map());

  // controllerRef stores current AbortController so previous requests can be aborted
  const controllerRef = useRef(null);

  /* -------------------------
   * Derived data
   * ------------------------- */
  // Map `hospitals` into options used by SearchBar / Dropdown components, filtered by selected region
  const filteredHospitalData = useMemo(() => {
    if (!Array.isArray(hospitals) || !region) return [];

    const regionLower = region.toLowerCase();
    return hospitals
      .filter(h => (h.region || '').toLowerCase() === regionLower)
      .map(h => ({
        label: (h.name || '').replace(/_/g, ' '),
        value: String(h.hospital_id ?? ''),
        raw: h,
      }));
  }, [hospitals, region]);

  // Called by SearchBar when a hospital is selected: set nama lokasi + address
  const searchbarSelect = (hosp_name, addr) => {
    setAlamat(addr);
    setLokasi({ label: hosp_name.replace(/_/g, ' '), addr });
  };
  
  /* -------------------------
   * Region selection: fetch hospitals (with caching + cancellation)
   * ------------------------- */
  const onSelectRegion = async (selectReg) => {
    // Normalize region key for cache
    const key = String(selectReg).toLowerCase();

    // If same region is selected again, do nothing
    if (region && region.toLowerCase() === key) return;

    setRegion(selectReg);
    setError(null);
    setHospitals([]);  // reset stale data immediately

    // Use cached list if available
    if (cacheRef.current.has(key)) {
      setHospitals(cacheRef.current.get(key));
      return;
    }

    // Abort previous request safely
    if (controllerRef.current) {
      controllerRef.current.abort();
      controllerRef.current = null;
    }
    const controller = new AbortController();
    controllerRef.current = controller;

    setLoading(true);
    try {
      const demoURL = API_BASE;
      const url = `${demoURL}/api/visits/hospital/${encodeURIComponent(selectReg)}`;
      const token = await AsyncStorage.getItem('token');


      const resp = await axios.get(url, {
        headers: buildAuthHeaders(token),
        signal: controller.signal,
        timeout: 10000,
      });

      const hospitalsRaw = Array.isArray(resp.data?.retrieved_hospitals)
        ? resp.data.retrieved_hospitals
        : [];

      const normalized = hospitalsRaw.map(h => ({
        hospital_id: Number(h.hospital_id),
        region: h.region || '',
        name: h.name || '',
        street: h.street || '',
        latitude: h.latitude ? Number(h.latitude) : null,
        longitude: h.longitude ? Number(h.longitude) : null,
      }));

      cacheRef.current.set(key, normalized);
      setHospitals(normalized);
    } catch (err) {
      if (axios.isCancel?.(err) || err.name === 'CanceledError') {
        console.log('Fetch aborted, ignoring...');
        return;
      }
      console.error('fetch error', err);
      setError(err?.response?.data?.message || 'Failed to load hospitals');
      setHospitals([]);
    } finally {
      setLoading(false);
      controllerRef.current = null;
    }
  };

  // URL builders (single source of truth)
  const getVisitsUrl = (baseUrl) => `${baseUrl}/api/visits`;
  const getSalesUrl = (baseUrl, visitId) => `${baseUrl}/api/visits/${visitId}/sales`;

  // Helper to check empty string 
  function isNonEmptyString (v) {typeof v === "string" && v.trim().length > 0};

  //Parse lat and longitude
  function parseCoords(coordsStr) {
    console.log('===== PARSE COORDS DEBUG =====');
    console.log('INPUT:', coordsStr);
    console.log('TYPE:', typeof coordsStr);
    console.log('JSON INPUT:', JSON.stringify(coordsStr));

    if (coordsStr == null) {
      console.log('FAILED: coords is null/undefined');
      return null;
    }

    const str = String(coordsStr).trim();

    console.log('STRING VALUE:', str);

    if (!str) {
      console.log('FAILED: empty string');
      return null;
    }

    const parts = str.split(',');

    console.log('RAW PARTS:', parts);
    console.log('PARTS LENGTH:', parts.length);

    if (parts.length !== 2) {
      console.log('FAILED: parts length is not 2');
      return null;
    }

    const latString = parts[0].trim();
    const lngString = parts[1].trim();

    console.log('LAT STRING:', latString);
    console.log('LNG STRING:', lngString);

    const lat = Number(latString);
    const lng = Number(lngString);

    console.log('LAT NUMBER:', lat);
    console.log('LNG NUMBER:', lng);

    console.log('LAT FINITE:', Number.isFinite(lat));
    console.log('LNG FINITE:', Number.isFinite(lng));

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      console.log('FAILED: invalid number');
      return null;
    }

    if (lat < -90 || lat > 90) {
      console.log('FAILED: latitude out of range');
      return null;
    }

    if (lng < -180 || lng > 180) {
      console.log('FAILED: longitude out of range');
      return null;
    }

    console.log('SUCCESS:', { lat, lng });
    console.log('==============================');

    return { lat, lng };
  }
  
  // helper for function headers
  const buildAuthHeaders = (token) => ({
    Authorization: `Bearer ${token}`,
  });

  const getMimeType = (image) => {
    if (image?.mimeType) return image.mimeType;
    if (image?.type && image.type.includes("/")) return image.type;

    const name = (image?.fileName || image?.uri || "").toLowerCase();

    if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "image/jpeg";
    if (name.endsWith(".png")) return "image/png";
    if (name.endsWith(".webp")) return "image/webp";
    if (name.endsWith(".heic")) return "image/heic";
    if (name.endsWith(".heif")) return "image/heif";

    return "image/jpeg";
  };

  const uploadImageToS3 = async ({
    image,
    visitId,
    formType,
    photoType,
  }) => {
    if (!image?.uri) return null;

    try {
      const baseUrl = API_BASE;
      const mimeType = getMimeType(image);
      const fileName =
        image.fileName ||
        image.name ||
        image.uri.split("/").pop() ||
        "photo.jpg";

      const fileResponse = await fetch(image.uri);
      const blob = await fileResponse.blob();

      const fileSize = image.fileSize ?? image.size ?? blob.size;

      const presignRes = await axios.post(`${baseUrl}/api/uploads/presign`, {
        fileName,
        contentType: mimeType,
        fileSize,
        visitId,
        formType,
        photoType,
      });

      const { uploadUrl, key } = presignRes.data;

      const uploadRes = await fetch(uploadUrl, {
        method: "PUT",
        headers: {
          "Content-Type": mimeType,
        },
        body: blob,
      });

      if (!uploadRes.ok) {
        throw new Error(`S3 upload failed with status ${uploadRes.status}`);
      }

      return {
        key,
        mimeType,
        fileSize,
        originalName: fileName,
      };
    } catch (err) {
      console.error("Image upload failed:", err?.response?.data || err.message || err);
      throw new Error("Image upload failed");
    }
  };

  /* -------------------------
  * submitForm()
  * - Normalize values
  * - Validate (draft vs final)
  * - Upload image if provided
  * - Create Visit -> Create Sales detail
  * ------------------------- */
  const submitForm = async ({ isDraft }) => {
    const baseUrl = API_BASE;

    const normalizeValue = (value, fallbackKeys = []) => {
      if (value == null) return "";

      if (typeof value === "object") {
        for (const key of fallbackKeys) {
          if (value[key] != null) {
            return String(value[key]).trim();
          }
        }

        return "";
      }

      return String(value).trim();
    };

    const showError = (message) => {
      alert(message);
      return null;
    };

    const getVisitIdFromResponse = (responseData) =>
      responseData?.visit_id ??
      responseData?.id ??
      responseData?.data?.id ??
      null;

    const validateFinalSubmit = ({
      name,
      region,
      lokasi,
      alamat,
      coords,
      tujuan,
      note,
    }) => {
      const missing = [];

      if (!isNonEmptyString(name)) missing.push("Nama Sales");
      if (!isNonEmptyString(region)) missing.push("Region");
      if (!isNonEmptyString(lokasi)) missing.push("Lokasi");
      if (!isNonEmptyString(alamat)) missing.push("Alamat");
      if (!isNonEmptyString(coords)) missing.push("Koordinat");
      if (!isNonEmptyString(tujuan)) missing.push("Tujuan Kunjungan");
      if (!isNonEmptyString(note)) missing.push("Note Kunjungan");

      return missing;
    };

    try {
      const [userIdRaw, token] = await Promise.all([
        AsyncStorage.getItem("user_id"),
        AsyncStorage.getItem("token"),
      ]);

      const userId = Number(userIdRaw);

      if (!userIdRaw || Number.isNaN(userId)) {
        return showError("Missing or invalid user_id. Please log in again.");
      }

      if (!token) {
        return showError("Missing token. Please log in again.");
      }

      if (!namaSales || !namaSales.trim()) {
        return showError("Tolong isi nama sales");
      }

      if (!lokasi || !normalizeValue(lokasi, ["label", "value"])) {
        return showError("Tolong isi nama lokasi");
      }

      const normalized = {
        salesName: normalizeValue(namaSales, ["value", "label"]),
        region: normalizeValue(region, ["value", "label"]),
        lokasi: normalizeValue(lokasi, ["label", "value"]),
        alamat: normalizeValue(alamat),
        coords: normalizeValue(coords),
        tujuan: normalizeValue(tujuan, ["value", "label"]),
        note: normalizeValue(note),
      };

      if (!isDraft) {
        const missingFields = validateFinalSubmit({
          name: normalized.salesName,
          region: normalized.region,
          lokasi: normalized.lokasi,
          alamat: normalized.alamat,
          coords: normalized.coords,
          tujuan: normalized.tujuan,
          note: normalized.note,
        });

        if (missingFields.length > 0) {
          return showError(
            `Please complete required fields:\n${missingFields
              .map((field) => `• ${field}`)
              .join("\n")}`
          );
        }
      }

      let parsedCoords = { lat: null, lng: null };

      if (normalized.coords) {
        const maybeParsed = parseCoords(normalized.coords);

        if (maybeParsed) {
          parsedCoords = maybeParsed;
        } else if (!isDraft) {
          return showError('Koordinat invalid. Format: "-6.214620, 106.845130"');
        }
      }

      const axiosCfg = {
        headers: buildAuthHeaders(token),
        timeout: 20000,
      };

      const draftFlag = isDraft ? 1 : 0;

      const visitPayload = {
        user_id: userId,
        customer_id: 1,
        visited_at: new Date().toISOString(),
        latitude: parsedCoords.lat != null ? String(parsedCoords.lat) : null,
        longitude: parsedCoords.lng != null ? String(parsedCoords.lng) : null,
        visit_type: "sales",
        note: normalized.note,
        is_draft: draftFlag,
        sales_category: "non_healthcare",
      };

      const visitRes = await axios.post(
        getVisitsUrl(baseUrl),
        visitPayload,
        axiosCfg
      );

      const visitId = getVisitIdFromResponse(visitRes?.data);

      if (!visitId) {
        console.error("Unexpected visit create response:", visitRes?.data);
        return showError(
          "Visit created but no visitId returned. Check backend response."
        );
      }

      let visitDocPhotos = [];

      if (dokumentasi?.uri) {
        const uploadedPhoto = await uploadImageToS3({
          image: dokumentasi,
          visitId,
          formType: "sales",
          photoType: "visit_documentation",
        });

        if (uploadedPhoto) {
          visitDocPhotos = [uploadedPhoto];
        }
      }

      const salesPayload = {
        visit_form_type: "non_healthcare",
        region: normalized.region || null,
        location_name: normalized.lokasi || null,
        location_address: normalized.alamat || null,
        visit_purpose: normalized.tujuan || null,
       
        sales_name: normalized.salesName || null,

        // old column is now unused
        visit_documentation: null,
        // old column is now unused 
        visit_status: null,

        // new generic photo table payload
        visitDocPhotos,

        is_draft: draftFlag,
      };

      await axios.post(getSalesUrl(baseUrl, visitId), salesPayload, axiosCfg);

      alert(isDraft ? "Draft saved!" : "Submitted successfully!");
      navigation.goBack();
    } catch (err) {
      const status = err?.response?.status;
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        "Unknown error";

      console.error("submitForm error:", {
        status,
        msg,
        data: err?.response?.data,
      });

      if (status === 401) {
        return alert("Session expired (401). Please log in again.");
      }

      if (status === 422) {
        return alert(`Validation failed (422): ${msg}`);
      }

      alert(`Failed to submit: ${msg}`);
    }
  };

  const onSubmit = () => submitForm({ isDraft: false });
  const onSave = () => submitForm({ isDraft: true });

  /* -------------------------
   * Keyboard visibility listeners
   * - Hide footer submit while typing
   * ------------------------- */
  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  /* -------------------------
   * Render
   * ------------------------- */
  return (

      <ImageBackground source={formBg} style={{ flex: 1 }} resizeMode="cover">
      
      <FormHeader title="Sales Visit Non Faskes" navigation={navigation} isEdit={isEdit} formId={formId}  hasUnsavedChanges={hasUnsavedChanges} />


      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <TouchableWithoutFeedback
          onPress={Keyboard.dismiss}
          accessible={false}
        >
          <KeyboardAwareScrollView
            style={[styles.formContent, { marginTop: HEADER_HEIGHT + 20 }]}
            contentContainerStyle={{
              paddingBottom: 70,
              paddingLeft: 20,
            }}
            enableAutomaticScroll={false}
            enableOnAndroid={true}
            keyboardOpeningTime={0}
            extraScrollHeight={0}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            nestedScrollEnabled
            enableResetScrollToCoords={false}
          >

            <DraftInfoBox/>

              <DropdownPicker
                value={namaSales}
                title="Nama Sales (draft)"
                options={nama_sales}
                onSelect={setNamaSales}
              />

              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <DropdownPicker
                  value={region}
                  title="Region"
                  options={regions}
                  onSelect={onSelectRegion}
                />
                {loading && <ActivityIndicator style={{ marginLeft: 8 }} />}
              </View>

              <InputBox
                value={lokasi}
                title="Nama Lokasi (draft)"
                onChangeText={setLokasi}
              />

              <InputBox
                value={alamat}
                title="Alamat Lokasi"
                onChangeText={setAlamat}
              />

              <CoordinateInput value={coords} onPress={setCoords} mode='plain' />

              <InputBox
                value={tujuan}
                title="Tujuan Kunjungan"
                onChangeText={setTujuanKunjungan}
              />

              <CameraInput
                image={dokumentasi}
                title="Dokumentasi kunjungan 0/1"
                onImageSelected={setDok}
              />

              <InputBox
                value={note}
                multiline={true}
                numberOfLines={5}
                title="Note Kunjungan"
                onChangeText={setNote}
              />

              <Text style={{ fontWeight: "bold", marginTop: 20, fontSize: 18 }}>
                Mohon dicek kembali sebelum menyelesaikan task !!
              </Text>

              {!keyboardVisible && !dropdownOpen && (
              <View
                style={{
                  paddingBottom: 40,
                  flexDirection: "row",
                  alignItems: "center",
                }}
              >
                <Footer mode="footer" title="Submit" onPress={isEdit ? onSubmitUpdate : onSubmit} />

                <TouchableOpacity
                  onPress={isEdit ? onSaveUpdate : onSave}
                  style={styles.saveBtn}
                  disabled={saving}
                >
                  {saving ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.saveText}>Save Draft</Text>
                  )}
                </TouchableOpacity>
              </View>
            )} 
          </KeyboardAwareScrollView>
        </TouchableWithoutFeedback>
      </KeyboardAvoidingView>
      </ImageBackground>
  );
}

/* -------------------------
 * Styles
 * ------------------------- */
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB' },
  formContent: { flex: 1 },
  saveBtn: {
    flex: 1,
    paddingVertical: 12,
    marginHorizontal: 8,
    borderRadius: 30,
    alignItems: 'center',
    backgroundColor: '#63bf3c',
    justifyContent: 'center',
    height: 55,
  },
  saveText: { color: '#fff', fontWeight: '700', fontSize: 18 },
  draftHintContainer: {
    backgroundColor: '#FEF3C7', // soft yellow
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#F59E0B',
},
draftHint: {
  color: '#92400E',
  fontSize: 13,
  lineHeight: 18,
  fontWeight: '500',
},
});
