/**
 * Form 1 Screen (Sales Visit Customer)
 * ----------------------------------
 * Screen used to create a "Sales Visit (Customer / Faskes)" form.
 *
 * Responsibilities:
 *  - Render a large form with fields: sales name, region, hospital/location,
 *    coordinates (GPS), address, user name, user position, visit purposes,
 *    visit status, documentation image, and notes.
 *  - Allow selecting hospitals by region (remote lookup).
 *  - Cache hospital lookups per-region to avoid repeated network calls.
 *  - Provide an image picker and upload images with the form as multipart/form-data.
 *  - Use API_URL from .env (with a fallback for local debugging).
 *  - Gracefully handle request cancellation, loading state and errors.
 *
 * Key behaviors:
 *  - onSelectRegion(selectReg): fetch hospitals for a region, cache results, supports AbortController.
 *  - onSubmit(): build FormData including optional image and send to backend `/api/forms/customer`.
 *  - Keyboard and dropdown states control when the footer submit button is visible.
 *
 * Notes for maintainers:
 *  - Replace hardcoded user_id fallback (currently read from AsyncStorage) with real auth state.
 *  - Ensure `API_URL` is defined in your environment for production builds.
 *  - axios is used for HTTP calls to benefit from cancellation and uniform error handling.
 */
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { 
  View, 
  StyleSheet, 
  Keyboard, 
  KeyboardAvoidingView, 
  Platform, 
  Text, 
  ActivityIndicator, 
  TouchableOpacity, 
  TouchableWithoutFeedback, 
  ImageBackground, 
  Alert 
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import FormHeader from '../../components/FormHeader';
import InputBox from '../../components/InputBox';
import CoordinateInput from '../../components/CoordinateInput';
import DropdownPicker from '../../components/DropdownPicker';
import MultiSelectCheckbox from '../../components/MultiselectCheckbox';
import CameraInput from '../../components/CameraInput';
import Footer from '../../components/Footer';
import SearchBar from '../../components/SearchBar';
import { nama_sales, regions, jabatan, status_kunjungan, jumlah_user } from "../../data/appData";
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import API_BASE from '../../config/api';
import formBg from '../../assets/form_bg.png';
import DraftInfoBox from '../../components/DraftInfoBox';


 const apiHost = API_BASE;


/**
 * HEADER_HEIGHT exported so other components/layout can align with the form header.
 */
export const HEADER_HEIGHT = 180;

/**
 * Form1Screen component
 * Props:
 *  - navigation: react-navigation object (used for navigation actions)
 */
export default function Form1Screen({ navigation, route }) {
  /* -------------------------
   * Local UI state
   * ------------------------- */
  const [selected, setSelected] = useState([]);         // multi-select choices for visit purposes
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [namaSales, setNamaSales] = useState('');       // selected sales (controlled by DropdownPicker)
  const [region, setRegion] = useState('');             // selected region (string)
  const [lokasi, setLokasi] = useState('');             // selected hospital name (string)
  const [alamat, setAlamat] = useState('');             // address text
  const [status, setStatus] = useState('');             // visit status
  const [note, setNote] = useState('');                 // notes about visit
  const [dokumentasi, setDok] = useState('');           // image asset (CameraInput)
  const [coords, setCoords] = useState('');             // coordinate string (lat, lng)
  const [dropdownOpen, setDropdownOpen] = useState(false); // whether any dropdown/modal is open
  // const [other, setOther] = useState('');               // 'other' text for multiselect
  
  const [loading, setLoading] = useState(false);        // loading state for hospital lookup
  const [error, setError] = useState(null);             // error message for hospital lookup
  const [hospitals, setHospitals] = useState([]);       // retrieved hospital list (normalized)
  const [jumlahUser, setJumlahUser] = useState('1');
  const [users, setUsers] = useState([
  { nama: '', jabatan: '' }
  ]);
  
  //state variables for loading and saving images, hospital list data
  const [saving, setSaving] = useState(false);        
  const [isDraft, setDraft] = useState(false);   
  const [resolvedImageUrls, setResolvedImageUrls] = useState({});
  const [loadingImages, setLoadingImages] = useState(false);

  const [salesOptions, setSalesOptions] = useState([]);

  // coords to check when visiting hospital
  const [selectedHospital, setSelectedHospital] = useState(null);

  const originalFormRef = useRef(null);
  const scrollRef = useRef(null);
  const noteInputRef = useRef(null);  
  
  const isEdit = route?.params?.isEdit ?? false;
  const formId = route?.params?.visitId;
  const visitData = route?.params?.visitData;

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
  const contacts =
    typeof data.customer_contacts === 'string'
      ? JSON.parse(data.customer_contacts)
      : data.customer_contacts ?? [];

  const cleanedContacts = contacts.filter(user => {
    return (
      user.nama?.trim() ||
      user.jabatan?.trim() ||
      user.tujuan?.length > 0 ||
      user.tujuan_lainnya?.trim() ||
      user.status?.trim()
    );
  });

  const lokasiValue = data.location_name
    ? { label: data.location_name }
    : null;

  const dokValue = await resolveExistingImages(data);
  const documentationValue = dokValue[0] ?? null;

  const coordsValue =
    formatCoords(data.latitude, data.longitude) ?? '';

  setUsers(cleanedContacts);
  setNamaSales(data.sales_name ?? '');
  setRegion(data.region ?? '');
  setLokasi(lokasiValue);
  setAlamat(data.location_address ?? '');
  setNote(data.note ?? '');
  setDok(documentationValue);
  setCoords(coordsValue);

  console.log(data)

  originalFormRef.current = buildComparableForm({
    namaSales: data.sales_name ?? '',
    region: data.region ?? '',
    lokasi: lokasiValue,
    alamat: data.location_address ?? '',
    note: data.note ?? '',
    users: cleanedContacts,
    isDraft: data.is_draft,

    // Use the local resolved value, not the state variable.
    dok: documentationValue,

    coords: coordsValue,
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
  users,
  isDraft,
}) => {
  const parsedCoords = parseCoords(coords);

  const normalizedUsers = Array.isArray(users)
    ? users.map(user => ({
        nama: user?.nama?.trim() ?? '',
        jabatan:
          typeof user?.jabatan === 'object'
            ? user.jabatan?.value ?? user.jabatan?.label ?? ''
            : user?.jabatan ?? '',
        tujuan: Array.isArray(user?.tujuan)
          ? user.tujuan
          : [],
        tujuan_lainnya: user?.tujuan_lainnya?.trim() ?? '',
        status:
          typeof user?.status === 'object'
            ? user.status?.value ?? user.status?.label ?? ''
            : user?.status ?? '',
      }))
    : [];

  return {
    sales_name: namaSales?.trim() ?? '',
    region: region ?? '',

    location_name:
      typeof lokasi === 'object'
        ? lokasi?.label ?? ''
        : lokasi ?? '',

    location_address: alamat?.trim() ?? '',
    note: note?.trim() ?? '',

    customer_contacts: normalizedUsers,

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

    is_draft: isDraft ? 1 : 0,
  };
};

  const hasUnsavedChanges = useMemo(() => {
    if (!isEdit || !originalFormRef.current) {
      return false;
    }

    const currentForm = buildComparableForm({
      namaSales,
      region,
      lokasi: lokasi?.label ?? '',
      alamat,
      note,
      users,
      dok: dokumentasi,
      coords,
      isDraft,
    });

    return (
      JSON.stringify(currentForm) !==
      JSON.stringify(originalFormRef.current)
    );
  }, [
    isEdit,
    isDraft,
    namaSales,
    region,
    lokasi,
    alamat,
    note,
    users,
    dokumentasi,
    coords,
  ]);

  useFocusEffect(
    useCallback(() => {
      console.log('SCREEN FOCUSED');
  
      if (isEdit && formId) {
        console.log('Calling getSalesDetail from focus');
        getSalesDetail();
      }
    }, [isEdit, formId])
  );

  /* -------------------------
   * Caching and cancellation helpers
   * ------------------------- */

  // cacheRef: store previously fetched hospitals per-region to avoid extra network calls
  const cacheRef = useRef(new Map());

  // controllerRef: keep the current AbortController so we can cancel previous fetches when selecting a new region
  const controllerRef = useRef(null);

  /* -------------------------
   * Derived / memoized data
   * ------------------------- */
  // Convert fetched hospitals into the shape used by SearchBar / Dropdown components,
  // and only include hospitals matching the currently selected region.
  const filteredHospitalData = useMemo(() => {
    if (!Array.isArray(hospitals) || !region) return [];

    const regionLower = region.toLowerCase();
    return hospitals
      .filter(h => (h.region || '').toLowerCase() === regionLower)   // exact region match
      .map(h => ({
        label: (h.name || '').replace(/_/g, ' '),   // display-friendly name
        value: String(h.hospital_id ?? ''),         // id as string
        raw: h                                       // full raw object (optional)
      }));
  }, [hospitals, region]);

  // callback used when user selects a hospital from SearchBar modal
  const searchbarSelect = (hospital) => {
    setAlamat(hospital.street);

    setLokasi({
      label: hospital.name.replace(/_/g, ' '),
      addr: hospital.street,
    });

    setSelectedHospital({
      name: hospital.name,
      street: hospital.street,
      latitude: Number(hospital.latitude),
      longitude: Number(hospital.longitude),
    });
  };

  /* -------------------------
   * Static options for multiselect
   * ------------------------- */
  const options = [
    'Presentasi',
    'Kunjungan Rutin',
    'Follow Up Produk',
    'Check Stock',
    'Trial',
    'Penanganan Complaint',
    'Join Visit',
    'Nego Harga',
    'Demo',
    'Lainnya'
  ];

  const fetchSales = async () => {
    try {
      const response = await axios.get(
        `${API_BASE}/api/employees?role=sales`
      );

      const options = response.data.map((employee) => ({
        label: employee.name,
        value: String(employee.employee_id),
      }));

      setSalesOptions(options);
    } catch (err) {
      console.error(
        "Failed to fetch sales employees:",
        err?.response?.data || err.message
      );
    }
  };

  /* -------------------------
   * Keyboard listeners (for hiding footer while keyboard open)
   * ------------------------- */
  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    fetchSales();
  }, []);

  const onJumlahUserSelect = (value) => {
    const count = Number(value);

    setJumlahUser(count.toString());

    setUsers((prev) => {
      const copy = [...prev];

      if (copy.length < count) {
        while (copy.length < count) {
          copy.push({
            nama: '',
            jabatan: '',
            tujuan: [],
            tujuan_lainnya: '',
            status: '',
          });
        }
      } else {
        copy.length = count;
      }

      return copy;
    });
  };

  /* -------------------------
   * onSelectRegion(selectReg)
   * - Fetch hospitals for a given region
   * - Use cache when available
   * - Cancel previous inflight request when selecting a new region
   * ------------------------- */
  const onSelectRegion = async (selectReg) => {

    setRegion(selectReg);
    setError(null);

    // Use cached result if available
    if (cacheRef.current.has(selectReg)) {
      setHospitals(cacheRef.current.get(selectReg));
      return;
    }

    // Cancel previous request (if any) to avoid race conditions
    if (controllerRef.current) {
      controllerRef.current.abort();
    }
    const controller = new AbortController();
    controllerRef.current = controller;

    setLoading(true);
    try {
      // Normalize API_URL and construct endpoint
      const demoURL = API_BASE;

      const url = `${demoURL}/api/visits/hospital/${encodeURIComponent(selectReg)}`;
      const token = await AsyncStorage.getItem('token');

      // axios GET with AbortController signal and a 10s timeout (optional)
      const resp = await axios.get(url, {
        headers: buildAuthHeaders(token),
        signal: controller.signal,
        timeout: 10000,
      });

      // Normalize response into a consistent array of hospital objects
      const hospitalsRaw = Array.isArray(resp.data?.retrieved_hospitals)
        ? resp.data.retrieved_hospitals
        : [];

      const normalized = hospitalsRaw.map(h => ({
        hospital_id: Number(h.hospital_id),
        region: h.region || '',
        name: h.name || '',
        street: h.street || '',
        latitude: h.latitude != null && h.latitude !== '' ? Number(h.latitude) : null,
        longitude: h.longitude != null && h.longitude !== '' ? Number(h.longitude) : null,
      }));

      // Cache normalized result for this region
      cacheRef.current.set(selectReg, normalized);

      setHospitals(normalized);
    } catch (err) {
      // Ignore cancellation errors (user selected another region)
      if (axios.isCancel?.(err) || err.name === 'CanceledError') {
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
  function isNonEmptyString (v) { return typeof v === "string" && v.trim().length > 0};

  //Parse lat and longitude
  function parseCoords (coordsStr) {
    if (!isNonEmptyString(coordsStr)) return null;

    // allow "lat,lng" or "lat, lng"
    const parts = coordsStr.split(",").map((s) => s.trim());
    if (parts.length !== 2) return null;

    const lat = Number(parts[0]);
    const lng = Number(parts[1]);

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;

    return { lat, lng };
  };
  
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

    const fileSize =
      image.fileSize ??
      image.size ??
      blob.size;

    const presignRes = await axios.post(
      `${baseUrl}/api/uploads/presign`,
      {
        fileName,
        contentType: mimeType,
        fileSize,
        visitId,
        formType,
        photoType,
      }
    );

    const { uploadUrl, key } = presignRes.data;

    const uploadRes = await fetch(uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": mimeType,
      },
      body: blob,
    });

    if (!uploadRes.ok) {
      const errorBody = await uploadRes.text();

      throw new Error(
        `S3 upload failed with status ${uploadRes.status}: ${errorBody}`
      );
    }

    return {
      key,
      mimeType,
      fileSize,
      originalName: fileName,
    };
  } catch (err) {
    console.error(
      "Image upload failed:",
      err?.response?.data ||
      err?.message ||
      err
    );

    throw new Error("Image upload failed");
  }
};

 const VISIT_FIELD_MAP = {
    note: 'note',
    is_draft: 'is_draft',
    latitude: 'latitude',
    longitude: 'longitude',
  };

  const DETAIL_FIELD_MAP = {
    sales_name: 'sales_name',
    region: 'region',
    customer_contacts: 'customer_contacts',
    location_name: 'location_name',
    location_address: 'location_address',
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

      console.log(
        '✓ Added update:',
        apiKey,
        JSON.stringify(currentValue)
      );
    } else {
      console.log('✗ No change');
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
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });

  let json = null;

  try {
    json = await resp.json();
  } catch (error) {
    console.error('FAILED TO PARSE PATCH RESPONSE:', error);
    throw error;
  }

  if (!resp.ok) {
    console.error('PATCH FAILED:', {
      status: resp.status,
      response: json,
    });

    throw new Error(
      json?.message || `Request failed (${resp.status})`
    );
  }

  return json;
};

const updateForm = async ({ isDraft }) => {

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
      users,
      note,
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

    const detailUpdates = getMappedUpdates({
      current: currentForm,
      original: originalForm,
      fieldMap: DETAIL_FIELD_MAP,
    });
    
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
        `${apiHost}/api/visits/${encodeURIComponent(
          formId
        )}/visit`,
        visitUpdates,
        token
      );
    }

    /*
     * This will always run because is_draft is always
     * included in detailUpdates.
     */
    await patchJson(
      `${apiHost}/api/visits/${encodeURIComponent(
        formId
      )}/sales`,
      detailUpdates,
      token
    );

    // Determine which photos were added or removed.
    const rawPhotoPayload = buildPhotoSyncPayload({
      originalPhotos: originalForm.documentation,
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
        `${apiHost}/api/visits/${encodeURIComponent(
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
      namaSales,
      region,
      lokasi,
      alamat,
      users,
      note,
      dok: uploadedDocumentation,
      coords,
      isDraft,
    });

    originalFormRef.current = savedForm;

    originalFormRef.current = savedForm;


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
    * submitForm()
    * - Validates draft vs final
    * - Creates visit header -> gets visitId
    * - Creates sales detail
    * ------------------------- */
  const submitForm = async ({ isDraft }) => {
    const baseUrl = API_BASE;

    const norm = (v) => (v?.value ?? v?.label ?? v ?? "").toString().trim();
    const fail = (msg) => {
      alert(msg);
      return null;
    };

    try {
      // --- Auth
      const [userIdRaw, token] = await Promise.all([
        AsyncStorage.getItem("user_id"),
        AsyncStorage.getItem("token"),
      ]);

      const userId = Number(userIdRaw);
      if (!userIdRaw || Number.isNaN(userId)) return fail("Missing/invalid user_id.");
      if (!token) return fail("Missing token.");
      
      if (!namaSales || !namaSales.trim()) {
        return fail('Tolong isi nama sales');
      }

      // --- Normalize
      const nameToSend = norm(namaSales);
      const regionToSend = norm(region);
      const lokasiToSend = norm(lokasi);
      const alamatToSend = norm(alamat);
      const coordsToSend = norm(coords);
      const noteToSend = norm(note);

      if (!isDraft) {
        const missing = [];

        if (!isNonEmptyString(nameToSend)) missing.push("Nama Sales");
        if (!isNonEmptyString(regionToSend)) missing.push("Region");
        if (!isNonEmptyString(lokasiToSend)) missing.push("Lokasi");
        if (!isNonEmptyString(alamatToSend)) missing.push("Alamat");
        if (!isNonEmptyString(coordsToSend)) missing.push("Koordinat");
        if (!isNonEmptyString(noteToSend)) missing.push("Note Kunjungan");
        if (!users || users.length === 0) missing.push("Nama & Jabatan User");


        if (missing.length) {
          alert(`Please complete required fields:\n${missing.map((m) => `• ${m}`).join("\n")}`);
          return;
        }
      }

      let parsed = { lat: null, lng: null };

      if (coordsToSend) {
        const maybeParsed = parseCoords(coordsToSend);

        if (maybeParsed) {
          parsed = maybeParsed;
        } else if (!isDraft) {
          return fail('Koordinat invalid. Format: "-6.214620, 106.845130"');
        }
      }

      const axiosCfg = {
        headers: buildAuthHeaders(token),
        timeout: 20000,
      };

      const draftToSend = isDraft ? 1 : 0;

      const visitPayload = {
        user_id: userId,
        customer_id: 1,
        visited_at: new Date().toISOString(),
        latitude: parsed.lat != null ? String(parsed.lat) : null,
        longitude: parsed.lng != null ? String(parsed.lng) : null,
        visit_type: "sales",
        note: noteToSend,
        is_draft: draftToSend,
        sales_category: 'healthcare'
      };

      const visitRes = await axios.post(getVisitsUrl(baseUrl), visitPayload, axiosCfg);

      const visitId =
        visitRes?.data?.visit_id ??
        visitRes?.data?.id ??
        visitRes?.data?.data?.id;

      if (!visitId) {
        console.error("Bad visit response:", visitRes?.data);
        return fail("Visit created but no ID returned.");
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
        visit_form_type: "healthcare",
        region: regionToSend,
        location_name: lokasiToSend,
        location_address: alamatToSend,
        //delete later
        visit_purpose: null,
        visit_status: null,
        visit_documentation: null,

        sales_name: nameToSend,
        customer_contacts: users,
        is_draft: draftToSend,
        sales_category: 'healthcare',
        //image field
        visitDocPhotos,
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

      console.error("submitForm error:", { status, msg });

      if (status === 401) return alert("Session expired.");
      if (status === 422) return alert(`Validation failed: ${msg}`);

      alert(`Submit failed: ${msg}`);
      }
  };

  const onSubmit = () => submitForm({ isDraft: false });
  const onSave = () => submitForm({ isDraft: true });

  /* -------------------------
   * Render
   * - Uses KeyboardAwareScrollView so inputs remain visible when keyboard opens
   * - Hides footer submit button while keyboard or dropdown/modal is open
   * ------------------------- */
  return (
    <View style={[styles.container, { overflow: 'visible' }]}>
      {/* Top form header */}
      <FormHeader title="Sales Visit Customer" navigation={navigation} isEdit={isEdit} formId={formId}  hasUnsavedChanges={hasUnsavedChanges} />
      <ImageBackground source={formBg} style={{ flex: 1 }} resizeMode="cover">

      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <KeyboardAwareScrollView
        ref={scrollRef}
        style={[styles.formContent, { marginTop: HEADER_HEIGHT + 20 }]}
        contentContainerStyle={{
          paddingBottom: 120,
          paddingLeft: 20,
        }}
        enableAutomaticScroll={true}
        enableOnAndroid={true}
        keyboardOpeningTime={0}
        extraHeight={100}
        extraScrollHeight={60}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
        enableResetScrollToCoords={false}
      >
          <DraftInfoBox></DraftInfoBox>
          
          {/* Form fields (composed from small, reusable components) */}
          <DropdownPicker
            value={namaSales}
            title="Nama Sales (draft)"
            options={salesOptions}
            onSelect={setNamaSales}
          />

          {/* Region dropdown triggers fetching hospitals */}
          <DropdownPicker value={region} title="Region" options={regions} onSelect={onSelectRegion} />
          
          {/* Loading indicator and error text for hospital lookups */}
          {loading && (
            <View style={styles.spinner}>
              <ActivityIndicator size="small" />
              <Text style={styles.spinnerText}>Loading hospitals…</Text>
            </View>
          )}
          {error && <Text style={styles.errorText}>{error}</Text>}

          {/* Searchable hospital selector */}
          <SearchBar value={lokasi} title="Nama Lokasi (draft)" onDropdownOpenChange={setDropdownOpen} onPress={searchbarSelect} hospitalData={hospitals} />

          {/* Location capture (GPS)  change to geofence when production, for dev test change to plain*/}
          <CoordinateInput
            value={coords}
            onPress={setCoords}
            mode='geofence'
            target={
              selectedHospital
                ? {
                    lat: selectedHospital.latitude,
                    lng: selectedHospital.longitude,
                  }
                : null
            }
            thresholdKm={1}
          />

          {/* Address and user/contact information */}
          <InputBox value={alamat} title="Alamat Lokasi" onChangeText={setAlamat} />

          <DropdownPicker
            value={jumlahUser}
            title="Jumlah User"
            options={jumlah_user}
            onSelect={onJumlahUserSelect}
          />

          {users.map((user, index) => (
            <View key={index}>
              <InputBox
                value={user.nama}
                title={`Nama User ${index + 1}`}
                onChangeText={(text) => {
                  setUsers((prev) => {
                    const copy = [...prev];
                    copy[index] = { ...copy[index], nama: text };
                    return copy;
                  });
                }}
              />
              
              <DropdownPicker
                value={user.jabatan?.value ?? user.jabatan}
                title={`Jabatan User ${index + 1}`}
                options={jabatan}
                onSelect={(value) => {
                  setUsers((prev) => {
                    const copy = [...prev];
                    copy[index] = {
                      ...copy[index],
                      jabatan: value,
                    };
                    return copy;
                  });
                }}
              />

              <MultiSelectCheckbox
                title="Tujuan Kunjungan"
                options={options}
                selected={user.tujuan || []}
                onChange={(value) => {
                  setUsers((prev) => {
                    const copy = [...prev];
                    copy[index] = {
                      ...copy[index],
                      tujuan: value,
                      tujuan_lainnya: value.includes("Lainnya")
                        ? copy[index].tujuan_lainnya || ""
                        : "",
                    };
                    return copy;
                  });
                }}
                otherValue={user.tujuan_lainnya || ""}
                onOtherChange={(text) => {
                  setUsers((prev) => {
                    const copy = [...prev];
                    copy[index] = { ...copy[index], tujuan_lainnya: text };
                    return copy;
                  });
                }}
              />

              <DropdownPicker
               value={user.status?.value ?? user.status}
                title="Status Kunjungan"
                options={status_kunjungan}
                onSelect={(value) => {
                  setUsers((prev) => {
                    const copy = [...prev];
                    copy[index] = { ...copy[index], status: value };
                    return copy;
                  });
                }}
              />
            </View>
          ))}

          {/* Documentation image */}
          <CameraInput image={dokumentasi} title="Dokumentasi kunjungan 0/1" onImageSelected={setDok} />

          {/* Notes */}
          <InputBox ref={noteInputRef} value={note} multiline={true} numberOfLines={5} title="Note Kunjungan (Hasil/Update Kunjungan)" onChangeText={setNote} 
            onFocus={() => {
              setTimeout(() => {
                if (noteInputRef.current) {
                  scrollRef.current?.scrollToFocusedInput(
                    noteInputRef.current,
                    220
                  );
                }
              }, 250);
            }}
          />

          <Text>Mohon dicek kembali sebelum menyelesaikan task !!</Text>
        </KeyboardAwareScrollView>
        </TouchableWithoutFeedback>


      {/* Footer submit: only visible when keyboard and dropdown are closed */}
      {!keyboardVisible && !dropdownOpen && (
        <View style={{ paddingBottom: 60, flexDirection:'row', alignItems:'center',  backgroundColor: 'transparent',}}>
          <Footer mode="footer" title="Submit" onPress={isEdit ? onSubmitUpdate : onSubmit} />
          <TouchableOpacity
            onPress={isEdit ? onSaveUpdate : onSave}
            style={styles.saveBtn}
            disabled={saving}
          >
            {saving
              ? <ActivityIndicator color="#fff" />
              : <Text style={styles.saveText}>Save Draft</Text>
            }
          </TouchableOpacity>
        </View>
      )}
      </ImageBackground>
    </View>
  );
}

/* -------------------------
 * Styles
 * ------------------------- */
const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#F9FAFB' },
  formContent: {flex: 1, paddingHorizontal: 0},
  spinner: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#f0f0f0',
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  spinnerText: {
    fontSize: 14,
    color: '#333',
  },
  errorText: {
    color: '#EF4444',
    marginTop: 8,
  },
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
  saveText: {color: '#fff', fontWeight: '700', fontSize: 18},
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
