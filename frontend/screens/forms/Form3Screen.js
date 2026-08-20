/**
 * Form3Screen — Technician Activity (Multi-Step Form)
 * --------------------------------------------------
 * This screen handles the creation of a "Technician Activity" form.
 *
 * MAIN FEATURES:
 *  • 3-step paginated form (page 1–3)
 *  • Uses a progress bar and dynamic content rendering
 *  • Collects technician activity data: purpose, date, product details, photos, etc.
 *  • Uses FormData to submit payload to backend
 *  • Handles multipart uploads for images (foto kegiatan + BA foto)
 *  • Hides bottom pagination bar when keyboard or dropdown picker is open
 *
 * IMPORTANT DETAILS:
 *  • DatePicker returns a JS Date; converted into YYYY-MM-DD format for MariaDB.
 *  • Dropdown values may be objects or plain strings — code safely normalizes them.
 *  • Uses KeyboardAwareScrollView for smooth scrolling with input fields.
 *  • FooterPagination controls navigation between steps & submission on final step.
 *
 * PROPS:
 *  @param {object} navigation - React Navigation stack navigator object.
 *
 * BACKEND ROUTE:
 *  POST `${API_URL}/api/forms/tech-activity`
 *
 * This file is intended to stay clean and declarative — complex logic (API, helpers)
 * should be separated when the project grows.
 */
import API_BASE from "../../config/api";
import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  Platform,
  Keyboard,
  ImageBackground,
  Alert,
  ActivityIndicator
} from "react-native";
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView } from "react-native-keyboard-aware-scroll-view";

import FormHeader from '../../components/FormHeader';
import DatePicker from "../../components/DatePicker";
import FooterPagination from "../../components/FooterPagination";
import InputBox from '../../components/InputBox';
import DropdownPicker from '../../components/DropdownPicker';
import SearchBar from "../../components/SearchBar";
import CameraInput from "../../components/CameraInput";
import MultiSelectCheckbox from '../../components/MultiselectCheckbox';


import { nama_teknisi, kuantitas_option, regions } from "../../data/appData";
import axios from "axios";
import AsyncStorage from '@react-native-async-storage/async-storage';
import DraftInfoBox from "../../components/DraftInfoBox";
import FormFooterBg from '../../assets/footer_form_2.png'


const dummyData = {
    note: "Performed preventive maintenance on ultrasound machine.",

    unit_quantity: 5,

    activity_date: "2026-07-16",

    technician_name: "Jason Sutanto",

    region: "Jakarta",

    location_name: "RS. Fatmawati",

    location_address: "Jl. RS. Fatmawati Raya No. 4, Jakarta Selatan",

    additional_technicians: "Andi, Budi",

    official_report_number: "BR-2026-0716-001",

    product_name: "Ultrasound System X200",

    product_type: "Ultrasound",

    brand_name: "GE Healthcare",

    serial_numbers: [
      "SN001",
      "SN002",
      "SN003",
      "SN004",
      "SN005",
    ],

    photos: [
      {
        id: 1,
        visit_id: 124,
        form_type: "technician_activity",
        photo_type: "activity",
        s3_key:
          "visit_photos/technician_activity/124/activity/1779345979910-photo1.jpg",
        original_name: "activity_1.jpg",
        mime_type: "image/jpeg",
        file_size: 350738,
        created_at: "2026-05-21T13:46:20.000Z",
      },
      {
        id: 2,
        visit_id: 124,
        form_type: "technician_activity",
        photo_type: "attendance",
        s3_key:
          "visit_photos/technician_activity/124/attendance/1779345979911-photo2.jpg",
        original_name: "attendance_1.jpg",
        mime_type: "image/jpeg",
        file_size: 285421,
        created_at: "2026-05-21T13:47:15.000Z",
      },
    ],
  };



const PRIMARY = "#3B82F6";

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


export default function Form3screen({ navigation, route }) {
  /** UI states */
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  /** Pagination state (1–3) */
  const [page, setPage] = useState(1);
  
  // change this field to select box 
  // const [visitPurpose, setVisitPurpose] = useState("");

  //change this to array too
  //  const [tekLain, setTekLain] = useState("");


  /** Form fields */
  const [technicianName, setTechnicianName] = useState("");
  const [visitPurpose, setVisitPurpose] = useState([]);
  const [tujuanLainnya, setTujuanLainnya] = useState('');
  const [notes, setNotes] = useState("");
  const [tgl_aktivitas, setTgl] = useState("");
  const [hospital, setHospital] = useState("");
  const [lokasi, setLokasi] = useState("");
  const [tekLain, setTekLain] = useState([]);
  const [prodName, setProdName] = useState("");
  const [tipeProd, setTipeProd] = useState("");
  const [kuantitas, setKuantitas] = useState(null);
  const [merkProd, setMerk] = useState("");
  const [beritaAcara, setBerita] = useState("");
  const [prodExist, setProdExist] = useState(false);
  const [isDraft, setIsDraft] = useState(false);
  const [prodId, setProdId] = useState(false);
  const scrollRef = useRef(null);
  const [activityPhotos, setActivityPhotos] = useState([]);
  const [attendancePhotos, setAttendancePhotos] = useState([]);
  const [serialPhotos, setSerialPhotos] = useState([]);
  const [serialNumbers, setSerialNumbers] = useState([""]);
  const [saving, setSaving] = useState(false);  

  const [loadingImages, setLoadingImages] = useState(false);
  
  // retrieved hospital list (normalized)
  const [hospitals, setHospitals] = useState([]);   
  // loading state for hospital lookup
  const [loading, setLoading] = useState(false);    
  // error message for hospital lookup    
  const [error, setError] = useState(null);  
  // selected region (string) to get hospital list
  const [region, setRegion] = useState('');             
            
  
  
  // variable to snapshot form data on edit mode
  const originalFormRef = useRef(null);

  const isEdit = route?.params?.isEdit ?? false;
  const formId = route?.params?.visitId;
  const visitData = route?.params?.visitData;

  
  
  const getActivityDetail = async () => {
    if (!isEdit || !formId) return;

    try {
      const url = `${API_BASE}/api/visits/activity/${formId}`;
      const token = await AsyncStorage.getItem('token');

      const response = await axios.get(url, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      // console.log(response.data)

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
        setActivityPhotos([]);
        setAttendancePhotos([]);
        setSerialPhotos([]);

        return {
          activityPhotos: [],
          attendancePhotos: [],
          serialPhotos: [],
        };
      }

      setLoadingImages(true);

      try {
        const activity = [];
        const attendance = [];
        const serial = [];

        for (const photo of obj.photos) {
          if (!photo?.s3_key) continue;

          const signedUrl = await getSignedImageUrl(photo.s3_key);

          if (!signedUrl) continue;

          const image = {
            ...photo,
            uri: signedUrl,
            isExisting: true,
          };

          switch (photo.photo_type) {
            case 'activity':
              activity.push(image);
              break;

            case 'attendance':
              attendance.push(image);
              break;

            case 'serial_number':
              serial.push(image);
              break;

            default:
              break;
          }
        }

        setActivityPhotos(activity);
        setAttendancePhotos(attendance);
        setSerialPhotos(serial);

        return {
          activityPhotos: activity,
          attendancePhotos: attendance,
          serialPhotos: serial,
        };
      } catch (err) {
        console.error(
          'resolveExistingImages failed:',
          err?.message || err
        );

        setActivityPhotos([]);
        setAttendancePhotos([]);
        setSerialPhotos([]);

        return {
          activityPhotos: [],
          attendancePhotos: [],
          serialPhotos: [],
        };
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

  
  const populateForm = async data => {

    const lokasiValue = data.location_name
      ? { label: data.location_name }
      : null;

    const serialValue = Array.isArray(data.serial_numbers)
      ? data.serial_numbers
      : data.serial_numbers
        ? [data.serial_numbers]
        : [''];

    const purpose = data.activity_purpose ?? {};

    const tekLainValue = data.additional_technicians
      ? data.additional_technicians
          .split(',')
          .map(name => name.trim())
      : [];

    // Service details
    setHospital(lokasiValue);
    setTgl(data.activity_date ?? '')

    setTechnicianName(data.technician_name ?? '')
    setNotes(data.activity_notes ?? '')
    setLokasi(data.location_address ?? '')
    setTekLain(tekLainValue);
    setVisitPurpose(purpose.selected ?? []);
    setTujuanLainnya(purpose.other ?? '');
    setBerita(data.official_report_number ?? '')

    // Product details
    setProdName(data.product_name ?? '');
    setTipeProd(data.product_type ?? '');
    setMerk(data.brand_name ?? '');
    setSerialNumbers(serialValue);
    setKuantitas(data.unit_quantity ?? null);

    // Resolve and load existing images
    const {
      activityPhotos: resolvedActivityPhotos,
      serialPhotos: resolvedSerialPhotos,
      attendancePhotos: resolvedAttendancePhotos,
    } = await resolveExistingImages(data);

    originalFormRef.current = buildComparableForm({
      note: data.activity_notes ?? '',
      quantity: data.unit_quantity ?? '',
      activityDate: data.activity_date ?? '',
      technicianName: data.technician_name ?? '',

      additionalTechnicians: tekLainValue,

      hospital: data.location_name ?? '',
      lokasi: data.location_address ?? '',

      visitPurpose: purpose.selected ?? [],
      tujuanLainnya: purpose.other ?? '',

      officialReportNumber:
        data.official_report_number ?? '',

      isDraft: data.is_draft ? 1 : 0,

      productId: data.product_id ?? null,
      productName: data.product_name ?? '',
      productType: data.product_type ?? '',
      brandName: data.brand_name ?? '',

      serialNumbers: serialValue,

      activityPhotos: resolvedActivityPhotos,
      attendancePhotos: resolvedAttendancePhotos,
      serialNumberPhotos: resolvedSerialPhotos,
    });
  };

 const normalizePhotosForComparison = photos =>
  (photos ?? []).map(photo => ({
    id: photo?.id ?? null,
    s3_key: photo?.s3_key ?? null,

    // Existing S3 URLs may change, so only compare local URIs
    // for newly selected images.
    local_uri:
      photo?.id || photo?.s3_key || photo?.isExisting
        ? null
        : photo?.uri ?? null,
  }));

 const buildComparableForm = ({
  note,
  quantity,
  activityDate,
  technicianName,
  hospital,
  lokasi,
  additionalTechnicians,
  visitPurpose,
  tujuanLainnya,
  officialReportNumber,
  isDraft,

  productId,
  productName,
  productType,
  brandName,
  serialNumbers,

  activityPhotos,
  attendancePhotos,
  serialNumberPhotos,
}) => ({
  note: note?.trim() ?? '',

  quantity:
    quantity === '' || quantity == null
      ? null
      : Number(quantity),

  activityDate: activityDate ?? '',

  technicianName: technicianName?.trim() ?? '',

  additionalTechnicians: Array.isArray(additionalTechnicians)
    ? additionalTechnicians.map(name => name.trim())
    : [],
  
 hospital:
  typeof hospital === 'string'
    ? hospital.trim()
    : hospital?.label?.trim() ?? '',


  lokasi:
    typeof lokasi === 'object'
      ? lokasi?.label ?? ''
      : lokasi?.trim() ?? '',

  activityPurpose: {
    selected: Array.isArray(visitPurpose)
      ? visitPurpose.map(item => item.trim())
      : [],
    other: tujuanLainnya?.trim() ?? '',
  },

  officialReportNumber:
    officialReportNumber?.trim() ?? '',
  isDraft: isDraft ? 1 : 0,

  productId: productId ?? null,
  productName: productName?.trim() ?? '',
  productType: productType?.trim() ?? '',
  brandName: brandName?.trim() ?? '',

  serialNumbers: Array.isArray(serialNumbers)
    ? serialNumbers
        .map(serial =>
          serial?.toString().trim().toUpperCase()
        )
        .filter(Boolean)
        .sort()
    : [],

  activityPhotos:
    normalizePhotosForComparison(activityPhotos),

  attendancePhotos:
    normalizePhotosForComparison(attendancePhotos),

  serialNumberPhotos:
    normalizePhotosForComparison(serialNumberPhotos),
});

 const hasUnsavedChanges = useMemo(() => {
  if (!isEdit || !originalFormRef.current) {
    return false;
  }

  const currentForm = buildComparableForm({
    note: notes,
    quantity: kuantitas,
    activityDate: tgl_aktivitas,
    technicianName,
    hospital,
    lokasi,
    additionalTechnicians: tekLain,
    activityPurpose: visitPurpose,
    officialReportNumber: beritaAcara,

    isDraft,

    productId: prodId,
    productName: prodName,
    productType: tipeProd,
    brandName: merkProd,
    serialNumbers,

    activityPhotos,
    attendancePhotos,
    serialNumberPhotos: serialPhotos,
  });

  return (
    JSON.stringify(currentForm) !==
    JSON.stringify(originalFormRef.current)
  );
}, [
  isEdit,
  isDraft,

  notes,
  kuantitas,
  tgl_aktivitas,
  technicianName,
  hospital,
  lokasi,
  
  tekLain,
  visitPurpose,
  beritaAcara,

  prodId,
  prodName,
  tipeProd,
  merkProd,
  serialNumbers,

  activityPhotos,
  attendancePhotos,
  serialPhotos,
]);

  useEffect(() => {
    if (isEdit) {
      getActivityDetail();
    }
  }, [isEdit, formId]);
   
  useEffect(() => {
    
    scrollRef.current?.scrollToPosition?.(0, 0, false);
  }, [page]);

  // left is variables in build comparable form
  // right is backend var names  

  const ACTIVITY_DETAIL_FIELD_MAP = {
    note: 'activity_notes',
    quantity: 'unit_quantity',
    tgl_aktivitas: 'activity_date' ,
    technicianName: 'technician_name',
    additional_technicians: 'additionalTechnicians',
    hospital : 'location_name',
    lokasi: 'location_address',
    visitPurpose: 'activity_purpose',
    officialReportNumber: 'official_report_number',
   
    prodId: 'product_id',
    prodName: 'product_name',
    tipeProd: 'product_type',
    merkProd: 'brand_name',
    serialNumbers: 'serial_numbers',
    isDraft: 'is_draft'
  };

  const VISIT_FIELD_MAP = {
     is_draft: 'isDraft'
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

const checkPhotoArray = photos => {
  if (!Array.isArray(photos)) return [];

  return photos.filter(photo => {
    return (
      Boolean(photo?.uri) &&
      !photo?.id &&
      !photo?.s3_key
    );
  });
};

// remove new marker to after insert
const removeNewPhotoMarkers = photos => {
  if (!Array.isArray(photos)) return [];

  return photos.map(photo => {
    const { __new, ...savedPhoto } = photo;
    return savedPhoto;
  });
};

const mergeUploadedPhotos = ({
  currentPhotos,
  uploadedPhotos,
  photoType,
}) => {
  const existingPhotos = Array.isArray(currentPhotos)
    ? currentPhotos.filter(
        photo => photo?.id || photo?.s3_key
      )
    : [];

  const newUploadedPhotos = Array.isArray(uploadedPhotos)
    ? uploadedPhotos.map(photo => ({
        ...photo,
        __new: true,
        photo_type:
          photo?.photo_type ?? photoType,
      }))
    : [];

  return [
    ...existingPhotos,
    ...newUploadedPhotos,
  ];
};

const mergePhotoSyncPayloads = (...payloads) => {
  return {
    delete_photo_ids: payloads.flatMap(
      payload => payload?.delete_photo_ids ?? []
    ),

    new_photos: payloads.flatMap(
      payload => payload?.new_photos ?? []
    ),
  };
};

const patchJson = async (url, body, token) => {
  console.log("PATCH URL:", url);
  console.log("PATCH body:", body);

  try {
    const resp = await fetch(url, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });

    console.log("PATCH status:", resp.status);

    const text = await resp.text();
    console.log("PATCH raw response:", text);

    let json = null;

    if (text) {
      try {
        json = JSON.parse(text);
      } catch {
        throw new Error(`Server returned invalid JSON: ${text}`);
      }
    }

    if (!resp.ok) {
      throw new Error(
        json?.message || `Request failed (${resp.status})`
      );
    }

    return json;
  } catch (error) {
    console.error("patchJson failed:", error);
    throw error;
  }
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

    const originalForm = originalFormRef.current;

    if (!originalForm) {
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
      note: notes,
      quantity: kuantitas,
      activityDate: tgl_aktivitas,
      technicianName,
      hospital: hospital,
      lokasi: lokasi,
      additionalTechnicians: tekLain,
      officialReportNumber: beritaAcara,
      isDraft: isDraft,
      visitPurpose: visitPurpose,
      tujuanLainnya: tujuanLainnya,

      productId: prodId,
      productName: prodName,
      productType: tipeProd,
      brandName: merkProd,
      serialNumbers,

      activityPhotos,
      attendancePhotos,
      serialNumberPhotos: serialPhotos,
    });

    /*
     * Only changed activity fields are included.
     * is_draft is always sent.
     */
    const detailUpdates = {
      ...getMappedUpdates({
        current: currentForm,
        original: originalForm,
        fieldMap: ACTIVITY_DETAIL_FIELD_MAP,
      }),
      is_draft: isDraft ? 1 : 0,
    };

   const draftValue = isDraft ? 1 : 0;

   const visitUpdates = getMappedUpdates({
      current: currentForm,
      original: originalForm,
      fieldMap: VISIT_FIELD_MAP,
    });

    if (originalForm.isDraft !== draftValue) {
      visitUpdates.is_draft = draftValue;
    }

    /*
     * Only upload local photos that do not already
     * have an id or S3 key.
     */
    const [
      uploadedActivityPhotos,
      uploadedAttendancePhotos,
      uploadedSerialPhotos,
    ] = await Promise.all([
      uploadPhotoArray({
        photos: checkPhotoArray(activityPhotos),
        formId,
        formType: 'technician_activity',
        photoType: 'activity',
      }),

      uploadPhotoArray({
        photos: checkPhotoArray(attendancePhotos),
        formId,
        formType: 'technician_activity',
        photoType: 'attendance',
      }),

      uploadPhotoArray({
        photos: checkPhotoArray(serialPhotos),
        formId,
        formType: 'technician_activity',
        photoType: 'serial_number',
      }),
    ]);

    /*
     * Keep existing photos that remain in state and
     * append the newly uploaded S3 photo objects.
     */
    const finalActivityPhotos = mergeUploadedPhotos({
      currentPhotos: activityPhotos,
      uploadedPhotos: uploadedActivityPhotos,
      photoType: 'activity',
    });

    const finalAttendancePhotos = mergeUploadedPhotos({
      currentPhotos: attendancePhotos,
      uploadedPhotos: uploadedAttendancePhotos,
      photoType: 'attendance',
    });

    const finalSerialPhotos = mergeUploadedPhotos({
      currentPhotos: serialPhotos,
      uploadedPhotos: uploadedSerialPhotos,
      photoType: 'serial_number',
    });

    const activityPayload = buildPhotoSyncPayload({
      originalPhotos:
        originalForm.activityPhotos,
      currentPhotos: finalActivityPhotos,
      formId,
      formType: 'technician_activity',
      defaultPhotoType: 'activity',
    });

    const attendancePayload = buildPhotoSyncPayload({
      originalPhotos:
        originalForm.attendancePhotos,
      currentPhotos: finalAttendancePhotos,
      formId,
      formType: 'technician_activity',
      defaultPhotoType: 'attendance',
    });

    const serialPayload = buildPhotoSyncPayload({
      originalPhotos:
        originalForm.serialNumberPhotos,
      currentPhotos: finalSerialPhotos,
      formId,
      formType: 'technician_activity',
      defaultPhotoType: 'serial_number',
    });

    const photoPayload = mergePhotoSyncPayloads(
      activityPayload,
      attendancePayload,
      serialPayload
    );

    const hasPhotoChanges =
      photoPayload.delete_photo_ids.length > 0 ||
      photoPayload.new_photos.length > 0;

    
     if (Object.keys(visitUpdates).length > 0) {
      console.log('error in visit update')
      await patchJson(
        `${API_BASE}/api/visits/${encodeURIComponent(
          formId
        )}/visit`,
        visitUpdates,
        token
      );
    }

    /*
     * Update the activity fields first.
     */
    await patchJson(
      `${API_BASE}/api/visits/${encodeURIComponent(
        formId
      )}/activity`,
      detailUpdates,
      token
    );

    /*
     * Synchronize photo records only when something
     * was added or removed.
     */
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
          ...photoPayload,
          user_id: userId,
          form_type: 'technician_activity',
        },
        token
      );
    }

    /*
     * Update local state with uploaded S3 objects.
     */
    setActivityPhotos(finalActivityPhotos);
    setAttendancePhotos(finalAttendancePhotos);
    setSerialPhotos(finalSerialPhotos);

    /*
     * Remove temporary __new markers before saving
     * the new comparison snapshot.
     */
    const savedActivityPhotos =
      removeNewPhotoMarkers(finalActivityPhotos);

    const savedAttendancePhotos =
      removeNewPhotoMarkers(finalAttendancePhotos);

    const savedSerialPhotos =
      removeNewPhotoMarkers(finalSerialPhotos);

    const savedForm = buildComparableForm({
      ...currentForm,
      activityPhotos: savedActivityPhotos,
      attendancePhotos: savedAttendancePhotos,
      serialNumberPhotos: savedSerialPhotos,
    });

    originalFormRef.current = savedForm;


    await getActivityDetail();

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

  /**
   * Format date for MariaDB (YYYY-MM-DD)
   */
  const setDate = (d) => {
    const formatted = new Date(d).toISOString().slice(0, 10);
    setTgl(formatted);
  };

  const onQuantityChange = (value) => {
    const count = Number(value);

    setKuantitas(value);

    setSerialNumbers((prev) => {
      const copy = [...prev];

      while (copy.length < count) {
        copy.push("");
      }

      copy.length = count;

      return copy;
    });
  };

  // cacheRef: store previously fetched hospitals per-region to avoid extra network calls
  const cacheRef = useRef(new Map());
  
  // controllerRef: keep the current AbortController so we can cancel previous fetches when selecting a new region
  const controllerRef = useRef(null);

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

  const searchbarSelect = (hospital) => {
    setLokasi(hospital.street);
    setHospital({ label: hospital.name.replace(/_/g, ' '), addr: hospital.street });
  };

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


  /**
   * Check if product exists in product db
   */  
  const onSerialBlur = async (serialValue) => {
    const baseUrl = API_BASE;
    const serial = serialValue.trim();

    if (!serial) return;

    try {
      const res = await fetch(
        `${baseUrl}/api/products/units/lookup/${encodeURIComponent(serial)}`
      );

      console.log(res)

      if (!res.ok) {
        // clearProductAutofill();
        setProdExist(false)
        return;
      }

      const data = await res.json();

      console.log('response data: ', data.unit);

      if (data.unit) {
        setProdName(data.unit.product_name || "");
        setTipeProd(data.unit.product_type || "");
        setMerk(data.unit.brand_name || "");
        setProdId(data.unit.product_id || "");
        setProdExist(true);
      }  else {
        console.log('clear prod data')
        // clearProductAutofill();
        setProdExist(false);
      }
    } catch (err) {
      console.error("[onSerialBlur] error:", err);
    }
  };

  /**
   * Keyboard listeners — hide bottom bar when typing
   */
  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      () => setKeyboardVisible(true)
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide",
      () => setKeyboardVisible(false)
    );
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  
  /** Pagination handlers */
  const goNext = () => setPage((p) => Math.min(3, p + 1));
  const goBack = () => setPage((p) => Math.max(1, p - 1));

  const getVisitsUrl = (baseUrl) => `${baseUrl}/api/visits`;
  const getActivityUrl = (baseUrl, visitId) => `${baseUrl}/api/visits/${visitId}/activity`;

  const buildAuthHeaders = (token) => ({
    Authorization: `Bearer ${token}`,
  });

  const getOrCreateProduct = async (body) => {
    try {
      const token = await AsyncStorage.getItem("token");

      const baseUrl = API_BASE;

      const response = await axios.post(
        `${baseUrl}/api/products/get-or-create`,
        body,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      console.log("Result:", response.data);
      return response.data;

    } catch (err) {
      console.log("Error:", err.response?.data || err.message);
      throw err;
    }
  };

  // Normalize picker/value shapes
  const pickValue = (x, fallback = "") => (x?.value ?? x?.label ?? x ?? fallback);

  // Consider trimming strings so "   " is treated as empty
  const isEmpty = (v) => v == null || (typeof v === "string" && v.trim() === "") || v === 0;

  // Turn [{key,value}] into { key: value }
  const fieldsToObject = (fields) =>
    fields.reduce((acc, f) => {
      acc[f.key] = f.value;
      return acc;
    }, {});

    // Build FormData from fields + optional files
    const buildActivityFormData = ({ fields, fotoKegiatan, fotoBa }) => {
    const fd = new FormData();

    // Append scalar fields
    for (const f of fields) {
      // FormData wants strings; allow numbers/dates but stringify safely
      const value =
        f.value instanceof Date
          ? f.value.toISOString()
          : f.value?.toString?.() ?? "";
      fd.append(f.key, value);
    }

    // Append files (React Native style)
    if (fotoKegiatan?.uri) {
      fd.append("selfie_photo", {
        uri: fotoKegiatan.uri,
        name: fotoKegiatan.fileName || "selfie.jpg",
        type: fotoKegiatan.type || "image/jpeg",
      });
    }

    if (fotoBa?.uri) {
      fd.append("attendance_document_photo", {
        uri: fotoBa.uri,
        name: fotoBa.fileName || "attendance.jpg",
        type: fotoBa.type || "image/jpeg",
      });
    }

    return fd;
  };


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

  const uploadPhotoArray = async ({
    photos = [],
    visitId,
    formType,
    photoType,
  }) => {
    if (!Array.isArray(photos) || photos.length === 0) return [];

    const uploaded = await Promise.all(
      photos.map((image) =>
        uploadImageToS3({
          image,
          visitId,
          formType,
          photoType,
        })
      )
    );

    return uploaded.filter(Boolean);
  };

  /**
   * handleSubmit — Submit technician activity form to backend
   * - Auth validation
   * - Normalize / prepare values
   * - Upload images
   * - Ensure product exists
   * - Validate draft vs final submit
   * - Create visit header
   * - Create activity detail
   */

  const handleSubmit = async ({ isDraft }) => {
  const baseURL = API_BASE;

  const fail = (message, extra = null) => {
    if (extra) {
      console.error("[handleSubmit] failure details:", extra);
    }

    alert(message);
    return null;
  };

  const getVisitId = (data) => {

    const resolvedId =
      data?.id ??
      data?.visit_id ??
      data?.visit?.id ??
      data?.visit?.visit_id ??
      data?.data?.id ??
      data?.data?.visit_id ??
      data?.data?.visit?.id ??
      data?.data?.visit?.visit_id ??
      null;

    return resolvedId;
  };

  const buildAxiosConfig = (token) => ({
    headers: {
      ...buildAuthHeaders(token),
      "Content-Type": "application/json",
    },
    timeout: 20000,
  });

  try {

    const [userIdRaw, token] = await Promise.all([
      AsyncStorage.getItem("user_id"),
      AsyncStorage.getItem("token"),
    ]);


    if (!token) {
      return fail("Session expired. Please login again.");
    }

    const userId = Number(userIdRaw);


    if (!userIdRaw || Number.isNaN(userId)) {
      return fail("Missing/invalid user_id. Please login again.");
    }

    /*
     * Basic validation that applies to both drafts and final submissions.
     */
    if (!technicianName || !technicianName.trim()) {
      return fail("Tolong isi nama teknisi");
    }

    if (!tgl_aktivitas || !tgl_aktivitas.trim()) {
      return fail("Tolong isi tanggal aktivitas");
    }

    const technicianNameValue = pickValue(technicianName);
    const additionalTechniciansValue = pickValue(tekLain);
    const quantityValue = pickValue(kuantitas);
    const hospitalNameValue = pickValue(hospital);

    const cleanedSerialNumbers = (serialNumbers ?? [])
      .map((serialNumber) => serialNumber?.trim())
      .filter(Boolean);

    const cleanedProductName = prodName?.trim() ?? "";
    const cleanedProductType = tipeProd?.trim() ?? "";
    const cleanedBrandName = merkProd?.trim() ?? "";

    /*
     * Determines whether the user entered any new product information.
     *
     * For drafts:
     * - If all product fields are empty, getOrCreateProduct is skipped.
     *
     * For final submissions:
     * - A product must either already exist or have product information.
     */
    const hasProductInput =
      Boolean(cleanedProductName) ||
      Boolean(cleanedProductType) ||
      Boolean(cleanedBrandName) ||
      cleanedSerialNumbers.length > 0;

    /*
     * Build the visit header before creating the visit.
     */
    const visitHeaderFields = [
      {
        key: "user_id",
        value: userId,
        label: "User",
      },
      {
        key: "customer_id",
        value: 1,
        label: "Customer ID",
      },
      {
        key: "visited_at",
        value: new Date().toISOString(),
        label: "Visit Date",
      },
      {
        key: "visit_type",
        value: "technician_activity",
        label: "Visit Type",
      },
      {
        key: "note",
        value: notes,
        label: "Notes",
      },
      {
        key: "latitude",
        value: null,
        label: "Latitude",
      },
      {
        key: "longitude",
        value: null,
        label: "Longitude",
      },
      {
        key: "is_draft",
        value: Number(isDraft),
        label: "Draft",
      },
    ];

    if (!isDraft) {
      if (!Array.isArray(visitPurpose) || visitPurpose.length === 0) {
        return showError("Tolong pilih Tujuan Kunjungan");
      }

      if (
        visitPurpose.includes("Lainnya") &&
        !tujuanLainnya?.trim()
      ) {
        return showError("Tolong isi Tujuan Kunjungan Lainnya");
      }

      if (!Array.isArray(tekLain)) {
        return showError("Data Teknisi Lain tidak valid");
      }

      if (tekLain.length > 4) {
        return showError("Maksimal 4 Teknisi Lain");
      }
    }


    /*
     * These fields are used only for validation.
     *
     * product_id is validated separately because a new product cannot receive
     * its ID until after the visit is created.
     */
    const activityFieldsForValidation = [
      {
        key: "unit_quantity",
        value: quantityValue,
        label: "Kuantitas Unit",
      },
      {
        key: "activity_date",
        value: tgl_aktivitas,
        label: "Tanggal Aktivitas",
      },
      {
        key: "technician_name",
        value: technicianNameValue,
        label: "Nama Teknisi",
      },
      {
        key: "location_name",
        value: hospitalNameValue,
        label: "Nama Lokasi",
      },
      {
        key: "location_address",
        value: lokasi,
        label: "Alamat Lokasi",
      },
      {
        key: "activity_notes",
        value: notes,
        label: "Catatan",
      },
      {
        key: "official_report_number",
        value: beritaAcara,
        label: "Nomor Berita Acara",
      },
    ];


    /*
     * Keep your existing draft rule:
     * a draft must at least contain a quantity.
     */
    if (!isDraft && isEmpty(quantityValue)) {
      return fail("Mohon isi kuantitas unit.");
    }

    /*
     * Validate final submission before creating anything in the database.
     */
    if (!isDraft) {
      const missingFields = activityFieldsForValidation.filter((field) =>
        isEmpty(field.value)
      );

      /*
       * For a final submission, either:
       * - an existing product must be selected, or
       * - information for a new product must be entered.
       */
      const hasExistingProduct =
        Boolean(prodExist) &&
        prodId != null &&
        prodId !== false &&
        prodId !== "";

      if (!hasExistingProduct && !hasProductInput) {
        missingFields.push({
          key: "product_id",
          value: null,
          label: "Produk",
        });
      }

      if (missingFields.length > 0) {
        return fail(
          `Tolong isi:\n${missingFields
            .map((field) => `• ${field.label}`)
            .join("\n")}`
        );
      }
    }

    const axiosCfg = buildAxiosConfig(token);

    /*
     * Step 1: Create the visit.
     */
    const visitPayload = fieldsToObject(visitHeaderFields);
    const visitsUrl = getVisitsUrl(baseURL);

    const visitRes = await axios.post(
      visitsUrl,
      visitPayload,
      axiosCfg
    );

    /*
     * Step 2: Extract and validate visitId.
     */
    const visitId = getVisitId(visitRes?.data);

    if (visitId == null || visitId === "") {
      return fail(
        "Failed to create visit (missing visitId).",
        visitRes?.data
      );
    }

    const normalizedVisitId = Number(visitId);


    if (
      !Number.isInteger(normalizedVisitId) ||
      normalizedVisitId <= 0
    ) {
      return fail("Failed to create visit (invalid visitId).", {
        visitId,
        visitResponse: visitRes?.data,
      });
    }

    /*
  * Step 3: Resolve product after visitId exists.
  */

  const hasExistingProduct =
    Boolean(prodExist) &&
    prodId != null &&
    prodId !== false &&
    prodId !== "";

  const shouldCreateProduct =
    !hasExistingProduct &&
    hasProductInput;

  let resolvedProductId = hasExistingProduct
    ? Number(prodId)
    : null;

  if (
    resolvedProductId != null &&
    Number.isNaN(resolvedProductId)
  ) {
    return fail("Invalid existing product ID.", {
      prodId,
    });
  }

  /*
  * Empty draft:
  * Do not call getOrCreateProduct.
  */
  if (isDraft && !hasExistingProduct && !hasProductInput) {

    resolvedProductId = null;
  }

  /*
  * New product information was entered:
  * Call getOrCreateProduct.
  */
  else if (shouldCreateProduct) {
    const productPayload = {
      visit_id: normalizedVisitId,
      serial_numbers: cleanedSerialNumbers,
      product_name: cleanedProductName,
      product_type: cleanedProductType,
      brand_name: cleanedBrandName,
      is_draft: Number(isDraft),
    };

    const productResponse = await getOrCreateProduct(
      productPayload
    );

    resolvedProductId =
      productResponse?.product?.id ??
      productResponse?.data?.product?.id ??
      productResponse?.data?.id ??
      productResponse?.id ??
      productResponse?.product_id ??
      null;

    if (
      resolvedProductId != null &&
      resolvedProductId !== ""
    ) {
      resolvedProductId = Number(resolvedProductId);
    }

    if (
      resolvedProductId != null &&
      Number.isNaN(resolvedProductId)
    ) {
      return fail(
        "Product was created, but the returned product ID is invalid.",
        productResponse
      );
    }

    if (!isDraft && resolvedProductId == null) {
      return fail(
        "Failed to create or retrieve product.",
        productResponse
      );
    }
  }

  /*
  * Existing product:
  * Use its ID and do not call getOrCreateProduct.
  */
  else if (hasExistingProduct) {
    console.log(
      "[handleSubmit] using existing product:",
      resolvedProductId
    );
  }

  /*
  * Final submission with no product data.
  * Normally this should already be caught by validation.
  */
  else {
    return fail("Tolong isi data produk.");
  }

  /*
   * Step 4: Upload photos using the created visit ID.
   */

    const uploadedActivityPhotos = await uploadPhotoArray({
      photos: activityPhotos ?? [],
      visitId: normalizedVisitId,
      formType: "technician_activity",
      photoType: "activity",
    });

    const uploadedAttendancePhotos = await uploadPhotoArray({
      photos: attendancePhotos ?? [],
      visitId: normalizedVisitId,
      formType: "technician_activity",
      photoType: "attendance",
    });

    const uploadedSerialPhotos = await uploadPhotoArray({
      photos: serialPhotos ?? [],
      visitId: normalizedVisitId,
      formType: "technician_activity",
      photoType: "serial_number",
    });

    /*
     * Step 5: Build the activity detail only after product resolution.
     */
    const activityFields = [
      {
        key: "unit_quantity",
        value: quantityValue,
        label: "Kuantitas Unit",
      },
      {
        key: "activity_date",
        value: tgl_aktivitas,
        label: "Tanggal Aktivitas",
      },
      {
        key: "technician_name",
        value: technicianNameValue,
        label: "Nama Teknisi",
      },
      {
        key: "location_name",
        value: hospitalNameValue,
        label: "Nama Lokasi",
      },
      {
        key: "location_address",
        value: lokasi,
        label: "Alamat Lokasi",
      },
      {
        key: "additional_technicians",
        value: tekLain.join(', '),
        label: "Teknisi Lain",
      },
      {
        key: "activity_purpose",
        value: {
          selected: visitPurpose,
          other: visitPurpose.includes("Lainnya")
            ? tujuanLainnya.trim()
            : "",
        },
        label: "Tujuan Kunjungan",
      },
      {
        key: "activity_notes",
        value: notes,
        label: "Catatan",
      },
      {
        key: "official_report_number",
        value: beritaAcara,
        label: "Nomor Berita Acara",
      },
      {
        key: "product_id",
        value: resolvedProductId,
        label: "Product Id",
      },
      {
        key: "is_draft",
        value: Number(isDraft),
        label: "Draft",
      },

      // Old database columns kept null.
      {
        key: "selfie_photo",
        value: null,
        label: "Foto Kegiatan",
      },
      {
        key: "attendance_document_photo",
        value: null,
        label: "Foto Berita Acara",
      },
    ];

    const activityPayload = fieldsToObject(activityFields);

    if (
      activityPayload.product_id != null &&
      activityPayload.product_id !== ""
    ) {
      activityPayload.product_id = Number(
        activityPayload.product_id
      );
    } else {
      /*
       * Explicitly send null for an empty draft product.
       * Remove this line if your fieldsToObject helper already preserves null.
       */
      activityPayload.product_id = null;
    }

    activityPayload.activity_photos =
      uploadedActivityPhotos ?? [];

    activityPayload.attendance_photos =
      uploadedAttendancePhotos ?? [];

    activityPayload.serial_number_photos =
      uploadedSerialPhotos ?? [];

    /*
     * Include the serial numbers in the activity detail if your backend
     * uses them to synchronize technician_activity_units.
     */
    activityPayload.serial_numbers = cleanedSerialNumbers;

    const activityUrl = getActivityUrl(
      baseURL,
      normalizedVisitId
    );

    const activityRes = await axios.post(
      activityUrl,
      activityPayload,
      axiosCfg
    );

    alert(
      isDraft
        ? "Draft saved."
        : "Submitted successfully!"
    );

    navigation.goBack();

    return activityRes?.data;
  } catch (error) {
    const status = error?.response?.status;

    const backendMessage =
      error?.response?.data?.message ??
      error?.response?.data?.error ??
      null;

    if (status === 401) {
      return fail("Session expired. Please login again.");
    }

    if (status === 422) {
      return fail(
        `Validation failed: ${
          backendMessage || "Please check your input."
        }`
      );
    }

    return fail(
      backendMessage ||
        error?.message ||
        "Failed to submit form. Please try again."
    );
  }
};

  const onSubmit = () => handleSubmit({ isDraft: false });
  const onSave = () => handleSubmit({ isDraft: true });

  /** Footer visibility logic */
  const showBottomBar = !keyboardVisible && !dropdownOpen;
  const leftDisabled = page === 1;
  const rightTitle = page !== 3 ? "Next" : "Submit";

  const handleRightPress = () => {
    if (page < 3) goNext();
    else handleSubmit();
  };

  return (
    <SafeAreaView style={styles.screen}>
      <FormHeader title="Technician Activity" navigation={navigation} isEdit={isEdit} formId={formId}  hasUnsavedChanges={hasUnsavedChanges} />

     <KeyboardAwareScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scrollContainer}
        enableOnAndroid
        extraScrollHeight={Platform.OS === 'ios' ? 20 : 100}
        keyboardShouldPersistTaps="handled"
        enableResetScrollToCoords={false}
      >
        <View style={styles.card}>
          {/* Progress Bar */}
        
        <View style={styles.progressRow}>
          <Text style={styles.stepText}>Step {page} of 3</Text>

          <View style={styles.progressContainer}>
            {[1, 2, 3].map(step => (
              <View
                key={step}
                style={[
                  styles.progressSegment,
                  step <= page && styles.progressSegmentActive,
                ]}
              />
            ))}
          </View>
        </View>

          {/* Step 1 */}
          {page === 1 && (
            <View style={styles.pageInner} >
              <DraftInfoBox backgroundColor="#EEF5FF"/>

              <MultiSelectCheckbox
                title="Tujuan Aktivitas"
                options={options}
                selected={visitPurpose}
                onChange={setVisitPurpose}
                otherValue={tujuanLainnya}
                onOtherChange={setTujuanLainnya}
              />
              
              <View style={styles.sectionHeader}>
                  <View style={styles.accentBar} />
                  <Text style={styles.sectionTitle}>Tanggal Aktivitas (draft)<Text style={{ color: 'red' }}>*</Text></Text>
              </View>

              <DatePicker value={tgl_aktivitas} onConfirm={setDate} />
              
              <View>
                <DropdownPicker
                  value={technicianName}
                  title="Nama Teknisi Yang Mengisi (draft)"
                  options={nama_teknisi}
                  onSelect={setTechnicianName}
                />
              </View>

              <DropdownPicker filterFlag={true} value={region} title="Region" options={regions} onSelect={onSelectRegion} />

              {/* Loading indicator and error text for hospital lookups */}
                {loading && (
                  <View style={styles.spinner}>
                    <ActivityIndicator size="small" />
                    <Text style={styles.spinnerText}>Loading hospitals…</Text>
                  </View>
                )}
              {error && <Text style={styles.errorText}>{error}</Text>}
              
              <SearchBar value={hospital} title="Nama Lokasi (draft)" onDropdownOpenChange={setDropdownOpen} onPress={searchbarSelect} hospitalData={hospitals} />

              <InputBox value={lokasi} title="Alamat Lokasi" onChangeText={setLokasi} />

              <MultiSelectCheckbox
                title="Teknisi Bertugas Lain"
                options={[
                  ...nama_teknisi.map(item => item.label),
                ]}
                selected={tekLain}
                onChange={setTekLain}
              />
            </View>
          )}

          {/* Step 2 */}
          {page === 2 && (
            <View style={styles.pageInner}>

              <Text style={styles.sectionTitle}>Detail Produk</Text>

              {prodExist === false && (
                <Text style={{ color: '#6B7280', marginTop: 4 }}>
                  Produk baru — silakan lengkapi detail produk
                </Text>
              )}


              <InputBox value={prodName} title="Nama Produk" onChangeText={setProdName} />
              <InputBox value={tipeProd} title="Tipe Produk" onChangeText={setTipeProd} />

              <DropdownPicker
                value={kuantitas}
                draftTitle={'(draft)'}
                title="Kuantitas Unit"
                options={kuantitas_option}
                onSelect={onQuantityChange}
              />

              <InputBox value={merkProd} title="Merk Produk" onChangeText={setMerk} />

              <Text style={[styles.sectionTitle, {marginTop: 20}]}>Serial Numbers:</Text>
               {serialNumbers.map((serial, index) => (
                <InputBox
                  key={index}
                  value={serial}
                  title={`Serial Number ${index + 1}`}
                  onChangeText={(text) => {
                    setSerialNumbers((prev) => {
                      const copy = [...prev];
                      copy[index] = text;
                      return copy;
                    });
                  }}
                  onBlur={() => onSerialBlur(serial)}
                />
                ))}

              
              <View style={{marginTop: 20}}/> 
              <InputBox value={beritaAcara} title="Nomor Berita Acara" onChangeText={setBerita} />
            </View>
          )}

          {/* Step 3 */}
          {page === 3 && (
            <View style={styles.pageInner}>
              <Text style={styles.sectionTitle}>Service Detail</Text>

              <CameraInput
                title="Foto Kegiatan"
                mode="multiple"
                maxFiles={2}
                images={activityPhotos}
                onImagesSelected={setActivityPhotos}
              />

              <CameraInput
                title="Foto Berita Acara dan Daftar Hadir"
                mode="multiple"
                maxFiles={5}
                images={attendancePhotos}
                onImagesSelected={setAttendancePhotos}
              />

              <CameraInput
                title="Foto Serial Number Produk"
                mode="multiple"
                maxFiles={20}
                galleryOnly
                images={serialPhotos}
                onImagesSelected={setSerialPhotos}
              />

              <InputBox multiline={true} numberOfLines={5} value={notes} title="Notes" onChangeText={setNotes} />

            </View>
          )}
        </View>
      </KeyboardAwareScrollView>

      {/* Bottom Navigation */}
      {showBottomBar && (
        <ImageBackground
          source={FormFooterBg}
          style={styles.footerContainer}
          imageStyle={styles.footerImage}
          resizeMode="cover"
        >
          <View style={styles.footerInner}>
            <FooterPagination
              page={page}
              mode={'submit'}
              leftDisabled={leftDisabled}
              lastPage={3}
              onLeftPress={goBack}
              onRightPress={handleRightPress}
              onSubmit={isEdit ? onSubmitUpdate : onSubmit}
              onSave={isEdit ? onSaveUpdate : onSave}
              rightTitle={rightTitle}
              navigation={navigation}
            />
          </View>
        </ImageBackground>
      )}
    </SafeAreaView>
  );
}

/* -------------------------- STYLES -------------------------- */
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f5f7fb" },
  scrollContainer: {
      paddingHorizontal: 18,
      paddingTop: 12,
      paddingBottom: 100,
      marginTop: 120,
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 18,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 6,
    minHeight: 520,
  },
  progressRow: { marginBottom: 14 },
  stepText: { fontSize: 12, color: "#6b7280", marginBottom: 6 },
  progressBarBackground: {
    height: 6,
    backgroundColor: "#eef2ff",
    width: "100%",
    borderRadius: 6,
    overflow: "hidden",
  },
  progressBarFill: { height: "100%", backgroundColor: PRIMARY },
  pageInner: { marginTop: 6 },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#111827",
    marginBottom: 10,
  },
  label: {
    fontSize: 16,
    fontWeight: "600",
    color: "#111827",
    marginBottom: 10,
    marginTop: 10,
  },
  footerContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 110,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
   draftHintContainer: {
    backgroundColor: '#FEF3C7', // soft yellow
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#F59E0B',
  },
  footerInner: {
    width: '100%',
    paddingHorizontal: 12,
  },
  draftHint: {
    color: '#92400E',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    marginTop: 16
  },

  accentBar: {
    width: 5,
    height: 25,
    borderRadius: 999,
    backgroundColor: '#2563EB',
    marginRight: 14,
  },

  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F2A6B',
  },

  footerImage: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  progressContainer: {
  flexDirection: 'row',
  gap: 8, // or marginRight on each segment if your RN version doesn't support gap
},

progressSegment: {
  flex: 1,
  height: 8,
  backgroundColor: '#E8EEF8',
  borderRadius: 10,
},

progressSegmentActive: {
  backgroundColor: '#2F6BFF',
},
});
