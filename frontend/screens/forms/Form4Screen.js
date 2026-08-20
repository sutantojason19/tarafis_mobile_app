/**
 * Form4screen — Technician Service (In-House)
 *
 * Multi-step screen to create a technician service form and upload it to backend.
 * - 3-step form flow (product details, customer/location, service detail)
 * - Uses KeyboardAwareScrollView and SafeAreaView for proper layout with keyboard
 * - Builds a multipart FormData payload (including optional images) and POSTs to:
 *     {API_URL}/api/forms/tech-service
 *
 * Notes:
 * - API_URL is read from .env and normalized (trailing slashes removed).
 * - Dropdown / picker values may be objects (with `.value` / `.label`) or simple strings;
 *   the code normalizes them before sending.
 * - onSubmit throws on error after showing a user-friendly alert (caller can catch if needed).
 */
import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  Platform,
  Keyboard,
  ImageBackground,
  Alert
} from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-aware-scroll-view";
import { SafeAreaView } from 'react-native-safe-area-context';
import FormHeader from '../../components/FormHeader';
import DatePicker from "../../components/DatePicker";
import FooterPagination from "../../components/FooterPagination";
import InputBox from '../../components/InputBox';
import DropdownPicker from '../../components/DropdownPicker';
import CameraInput from "../../components/CameraInput";
import { kuantitas_option } from "../../data/appData";
import axios from "axios";
import AsyncStorage from '@react-native-async-storage/async-storage';
import API_BASE from "../../config/api";
import DraftInfoBox from "../../components/DraftInfoBox";
import FormFooterBg from '../../assets/footer_form_2.png'


const PRIMARY = "#3B82F6";

export default function Form4screen({ navigation, route }) {
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [page, setPage] = useState(1); // 1..3

  // revise this i might delete these old variables 
  // const [kuantitas, setKuantitas] = useState(null);
  // const [fotoKoreksi, setfotoKoreksi] = useState("");
  // const [fotoCapa, setFotoCapa] = useState("");
  // const [fotoAlat, setFotoAlat] = useState("");


  // Form state
  const [productType, setProductType] = useState("");
  const [lokasi, setLokasi] = useState("");
  const [serialNum, setSerialNum] = useState("");
  const [prodName, setProdName] = useState("");
  const [merkProd, setMerk] = useState("");
  const [namaCust, setNamaCust] = useState("");
  const [kontakCust, setKontak] = useState("");
  const [estimasi, setEstimasi] = useState("");
  const [tgl, setTgl] = useState("");
  const [masalah, setMasalah] = useState("");
  const [koreksi, setKoreksi] = useState("");
  const [capa, setCapa] = useState("");
  const [deskMas, setDesMas] = useState("");
  const [prodExist, setProdExist] = useState(false);
  const [isDraft, setIsDraft] = useState(false);
  const [prodId, setProdID] = useState();
  
  // variables to store image fields 
  const [beforeServicePhotos, setbeforeServicePhotos] = useState([]);
  const [capaImages, setCapaImages] = useState([]);
  const [correctiveImages, setCorrectiveImages] = useState([]);

  const [loadingImages, setLoadingImages] = useState(false);
  const [saving, setSaving] = useState(false);  

  const originalFormRef = useRef(null);
  
  const isEdit = route?.params?.isEdit ?? false;
  const formId = route?.params?.visitId;
  const visitData = route?.params?.visitData;
 
  const getServiceDetail = async () => {
    if (!isEdit || !formId) return;

    try {
      const url = `${API_BASE}/api/visits/service/${formId}`;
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

      populateForm(mergedData);

    } catch (error) {
      console.error(
        'error getting sales detail:',
        error?.response?.data || error.message
      );
    }
  };

  const resolveExistingImages = useCallback(
    async (obj) => {
      if (!Array.isArray(obj?.photos) || obj.photos.length === 0) {
        setbeforeServicePhotos([]);
        setCapaImages([]);
        setCorrectiveImages([]);

        return {
          beforeServicePhotos: [],
          capaImages: [],
          correctiveImages: [],
        };
      }

      setLoadingImages(true);

      try {
        const beforeService = [];
        const capaImage = [];
        const correctiveImage = [];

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
            case 'before_service':
              beforeService.push(image);
              break;

            case 'capa_action_image':
              capaImage.push(image);
              break;

            case 'corrective_proof':
              correctiveImage.push(image);
              break;

            default:
              console.log(
                'Unknown photo type:',
                photo.photo_type
              );
              break;
          }
        }

        setbeforeServicePhotos(beforeService);
        setCapaImages(capaImage);
        setCorrectiveImages(correctiveImage);

        return {
          beforeServicePhotos: beforeService,
          capaImages: capaImage,
          correctiveImages: correctiveImage,
        };
      } catch (err) {
        console.error(
          'resolveExistingImages failed:',
          err?.message || err
        );

        setbeforeServicePhotos([]);
        setCapaImages([]);
        setCorrectiveImages([]);

        return {
          beforeServicePhotos: [],
          capaImages: [],
          correctiveImages: [],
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
    
    // Service details
    setNamaCust(data.customer_name ?? '');
    setKontak(data.customer_contact ?? '');
    setTgl(data.pickup_date ?? '');
    setLokasi(data.healthcare_facility_name ?? '');

    setMasalah(data.root_cause ?? '');
    setEstimasi(data.resolution_estimate ?? '');
    setDesMas(data.issue_description ?? '');
    setKoreksi(data.corrective_action ?? '');
    setCapa(data.capa_action ?? '');

    // Product details
    setProdName(data.product_name ?? '');
    setProductType(data.product_type ?? '');
    setMerk(data.brand_name ?? '');
    setSerialNum(data.serial_number ?? '');

    // Resolve and load existing images
    const {
      beforeServicePhotos: resolvedBeforeServicePhotos,
      capaImages: resolvedCapaImages,
      correctiveImages: resolvedCorrectiveImages,
    } = await resolveExistingImages(data);

    originalFormRef.current = buildComparableForm({
      productType: data.product_type ?? '',
      lokasi: data.healthcare_facility_name ?? '',
      serialNum: data.serial_number ?? '',
      prodName: data.product_name ?? '',
      merkProd: data.brand_name ?? '',
      namaCust: data.customer_name ?? '',
      kontakCust: data.customer_contact ?? '',
      estimasi: data.resolution_estimate ?? '',
      tgl: data.pickup_date ?? '',
      masalah: data.root_cause ?? '',
      koreksi: data.corrective_action ?? '',
      capa: data.capa_action ?? '',
      deskMas: data.issue_description ?? '',
      isDraft: data.is_draft ? 1 : 0,

      beforeServicePhotos: resolvedBeforeServicePhotos,
      capaImages: resolvedCapaImages,
      correctiveImages: resolvedCorrectiveImages,
    });
  };

  const normalizePhotos = photos =>
  (photos ?? []).map(photo => ({
    id: photo.id ?? null,
    s3_key: photo.s3_key ?? null,
    local_uri: photo.isExisting
      ? null
      : photo.uri ?? null,
  }));

  const buildComparableForm = ({
    productType,
    lokasi,
    serialNum,
    prodName,
    merkProd,
    namaCust,
    kontakCust,
    estimasi,
    tgl,
    masalah,
    koreksi,
    capa,
    deskMas,
    beforeServicePhotos,
    capaImages,
    correctiveImages,
    isDraft,
  }) => {
    return {
      healthcare_facility_name:
        lokasi?.label ?? lokasi ?? '',

      customer_name: namaCust?.trim() ?? '',
      customer_contact: kontakCust?.trim() ?? '',
      pickup_date: tgl ?? '',
      resolution_estimate: estimasi ?? '',

      root_cause: masalah?.trim() ?? '',
      issue_description: deskMas?.trim() ?? '',
      corrective_action: koreksi?.trim() ?? '',
      capa_action: capa?.trim() ?? '',

      product_name: prodName?.trim() ?? '',
      product_type: productType?.trim() ?? '',
      brand_name: merkProd?.trim() ?? '',

      isDraft: isDraft ? 1 : 0,

      serial_number: serialNum?.trim() ?? '',

      // Keep these names consistent with the rest of your form code
      beforeServicePhotos: normalizePhotos(beforeServicePhotos),
      capaImages: normalizePhotos(capaImages),
      correctiveImages: normalizePhotos(correctiveImages),
    };
  };

  const hasUnsavedChanges = useMemo(() => {
    if (!isEdit || !originalFormRef.current) {
      return false;
    }

    const currentForm = buildComparableForm({
      productType,
      lokasi,
      serialNum,
      prodName,
      merkProd,
      namaCust,
      kontakCust,
      estimasi,
      tgl,
      masalah,
      koreksi,
      capa: capa,
      deskMas,
      isDraft,

      beforeServicePhotos,
      capaImages,
      correctiveImages,
    });

    return (
      JSON.stringify(currentForm) !==
      JSON.stringify(originalFormRef.current)
    );
  }, [
    isEdit,

    // product data
    productType,
    lokasi,
    serialNum,
    prodName,
    merkProd,

    // service detial
    namaCust,
    kontakCust,
    estimasi,
    tgl,
    masalah,
    koreksi,
    capa,
    deskMas,
    isDraft,

    // image data
    beforeServicePhotos,
    capaImages,
    correctiveImages,
  ]);

  const SERVICE_DETAIL_FIELD_MAP = {
    healthcare_facility_name: 'healthcare_facility_name',

    customer_name: 'customer_name',
    customer_contact: 'customer_contact',

    pickup_date: 'pickup_date',
    resolution_estimate: 'resolution_estimate',

    root_cause: 'root_cause',
    issue_description: 'issue_description',
    corrective_action: 'corrective_action',
    capa_action: 'capa_action',

    product_name: 'product_name',
    product_type: 'product_type',
    brand_name: 'brand_name',

   serial_number: 'serial_number',

    isDraft: 'is_draft',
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

  /*
   * IDs that originally existed in the DB.
   */
  const oldPhotoIds = new Set(
    oldPhotos
      .map(photo => photo?.id)
      .filter(id => id !== null && id !== undefined)
  );

  /*
   * IDs that still exist in the current form state.
   * Newly uploaded photos do not have DB ids yet,
   * so ignore photos marked with __new.
   */
  const currentExistingPhotoIds = new Set(
    newPhotosState
      .filter(photo => !photo?.__new)
      .map(photo => photo?.id)
      .filter(id => id !== null && id !== undefined)
  );

  console.log(
    'OLD PHOTO IDS:',
    [...oldPhotoIds]
  );

  /*
   * Anything that existed originally but no longer
   * exists in current state should be deleted.
   */
  const delete_photo_ids = [...oldPhotoIds].filter(
    id => !currentExistingPhotoIds.has(id)
  );


  /*
   * Find photos that were newly uploaded to S3.
   */
  const newUploadedPhotos = newPhotosState.filter(
    (photo, index) => {
      const isNew = photo?.__new === true;

      const s3Key =
        photo?.s3_key ??
        photo?.key ??
        null;

      const hasS3Key = Boolean(s3Key);

      return isNew && hasS3Key;
    }
  );

  /*
   * Convert frontend/S3 photo objects into the
   * format expected by the backend.
   */
  const mappedNewPhotos = newUploadedPhotos.map(
    (photo, index) => {
      const mappedPhoto = {
        visit_id: Number(visitId),

        form_type: formType,

        photo_type:
          photo?.photo_type ??
          defaultPhotoType,

        s3_key:
          photo?.s3_key ??
          photo?.key,

        original_name:
          photo?.original_name ??
          photo?.originalName ??
          photo?.fileName ??
          photo?.name ??
          null,

        mime_type:
          photo?.mime_type ??
          photo?.mimeType ??
          photo?.type ??
          null,

        file_size:
          photo?.file_size ??
          photo?.fileSize ??
          photo?.size ??
          null,
      };

      return mappedPhoto;
    }
  );

  /*
   * Final validation before sending to backend.
   */
  const new_photos = mappedNewPhotos.filter(
    (photo, index) => {
      const valid =
        Boolean(photo?.s3_key) &&
        Boolean(photo?.photo_type);

      return valid;
    }
  );

  const result = {
    delete_photo_ids,
    new_photos,
  };

  return result;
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
  console.log('PATCH URL:', url);
  console.log('PATCH PAYLOAD:', body);

  const resp = await fetch(url, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });

  const data = await resp.json().catch(() => null);

  console.log('PATCH STATUS:', resp.status);
  console.log('PATCH RESPONSE:', data);

  if (!resp.ok) {
    throw new Error(data?.message || `PATCH failed: ${resp.status}`);
  }

  return data;
};

const updateForm = async ({ isDraft }) => {
  // console.log('save form');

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
    // console.log('orig form ref in update method: ',originalFormRef)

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
      productType,
      lokasi,
      serialNum,
      prodName,
      merkProd,
      namaCust,
      kontakCust,
      estimasi,
      tgl,
      masalah,
      koreksi,
      capa: capa,
      deskMas,
      isDraft,

      beforeServicePhotos,
      capaImages,
      correctiveImages,
    })

    /*
     * Only changed activity fields are included.
     * is_draft is always sent.
     */
    const detailUpdates = {
      ...getMappedUpdates({
        current: currentForm,
        original: originalForm,
        fieldMap: SERVICE_DETAIL_FIELD_MAP,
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
      uploadedBeforeServicePhotos,
      uploadedCapaImages,
      uploadedCorrectiveImages,
    ] = await Promise.all([
      uploadPhotoArray({
        photos: checkPhotoArray(beforeServicePhotos),
        visitId: formId,
        formType: 'technician_service',
        photoType: "before_service",
      }),

      uploadPhotoArray({
        photos: checkPhotoArray(capaImages),
        visitId: formId,
        formType: 'technician_service',
        photoType: "capa_action_image",
      }),

      uploadPhotoArray({
        photos: checkPhotoArray(correctiveImages),
        visitId: formId,
        formType: 'technician_service',
        photoType: "corrective_proof",
      }),
    ]);

    /*
     * Keep existing photos that remain in state and
     * append the newly uploaded S3 photo objects.
     */
    const finalBeforeServicePhotos = mergeUploadedPhotos({
      currentPhotos: beforeServicePhotos,
      uploadedPhotos: uploadedBeforeServicePhotos,
      photoType: 'before_service',
    });

    const finalCapaPhotos = mergeUploadedPhotos({
      currentPhotos: capaImages,
      uploadedPhotos: uploadedCapaImages,
      photoType: 'capa_action_image',
    });

    const finalCorrectivePhotos = mergeUploadedPhotos({
      currentPhotos: correctiveImages,
      uploadedPhotos: uploadedCorrectiveImages,
      photoType: 'corrective_proof',
    });


    const beforeServicePayload = buildPhotoSyncPayload({
      originalPhotos: originalForm.beforeServicePhotos,
      currentPhotos: finalBeforeServicePhotos,
      visitId: formId,
      formType: 'technician_service',
      defaultPhotoType: 'before_service',
    });

  const capaImagesPayload = buildPhotoSyncPayload({
    originalPhotos: originalForm.capaImages,
    currentPhotos: finalCapaPhotos,
    visitId: formId,
    formType: 'technician_service',
    defaultPhotoType: 'capa_action_image',
  });

  const correctiveImagePayload = buildPhotoSyncPayload({
    originalPhotos: originalForm.correctiveImages,
    currentPhotos: finalCorrectivePhotos,
    visitId: formId,
    formType: 'technician_service',
    defaultPhotoType: 'corrective_proof',
  });

  /*
  * Debug each payload separately.
  */
  
  const photoPayload = mergePhotoSyncPayloads(
    beforeServicePayload,
    capaImagesPayload,
    correctiveImagePayload
  );

  /*
  * Debug final merged payload.
  */

  const hasPhotoChanges =
    (photoPayload?.delete_photo_ids?.length ?? 0) > 0 ||
    (photoPayload?.new_photos?.length ?? 0) > 0;
    
     if (Object.keys(visitUpdates).length > 0) {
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
      )}/service`,
      detailUpdates,
      token
    );

    /*
     * Synchronize photo records only when something
     * was added or removed.
     */
   if (hasPhotoChanges) {
      const userId = await AsyncStorage.getItem('user_id');

      if (!userId) {
        throw new Error('Missing user id.');
      }

      const finalPhotoPayload = {
        ...photoPayload,
        user_id: Number(userId),
        form_type: 'technician_service',
      };

      const photoPatchUrl =
        `${API_BASE}/api/visits/${encodeURIComponent(formId)}/photos`;

      console.log('========== PHOTO DB PATCH ==========');

      console.log('PHOTO PATCH URL:', photoPatchUrl);

      console.log(
        'PHOTO PATCH PAYLOAD:',
        JSON.stringify(finalPhotoPayload, null, 2)
      );

      console.log('PHOTO PATCH SUMMARY:', {
        visitId: formId,
        userId: Number(userId),
        formType: 'technician_service',
        newPhotos: finalPhotoPayload.new_photos?.length ?? 0,
        deletePhotoIds:
          finalPhotoPayload.delete_photo_ids?.length ?? 0,
      });

      const result = await patchJson(
        photoPatchUrl,
        finalPhotoPayload,
        token
      );

      console.log('PHOTO PATCH RESULT:', result);
      console.log('========== PHOTO DB PATCH END ==========');
    } else {
      console.log(
        'PHOTO PATCH SKIPPED: no photo changes detected'
      );
    }

    /*
     * Update local state with uploaded S3 objects.
     */
    setbeforeServicePhotos(finalBeforeServicePhotos);
    setCapaImages(finalCapaPhotos);
    setCorrectiveImages(finalCorrectivePhotos);

    /*
     * Remove temporary __new markers before saving
     * the new comparison snapshot.
     */
    const savedBeforeServicePhotos =
    removeNewPhotoMarkers(finalBeforeServicePhotos);

  const savedCapaPhotos =
    removeNewPhotoMarkers(finalCapaPhotos);

  const savedCorrectivePhotos =
    removeNewPhotoMarkers(finalCorrectivePhotos);

  // IMPORTANT: update actual React state too
  setbeforeServicePhotos(savedBeforeServicePhotos);
  setCapaImages(savedCapaPhotos);
  setCorrectiveImages(savedCorrectivePhotos);

  const savedForm = buildComparableForm({
    ...currentForm,
    beforeServicePhotos: savedBeforeServicePhotos,
    capaImages: savedCapaPhotos,
    correctiveImages: savedCorrectivePhotos,
  });

  originalFormRef.current = savedForm;

  await getServiceDetail();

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

useEffect(() => {
  if (isEdit) {
    getServiceDetail();
  }
}, [isEdit, formId]);
  

  // Convert Date -> YYYY-MM-DD
  const setDate = (d) => {
    const formattedDate = new Date(d).toISOString().slice(0, 10);
    setTgl(formattedDate);
  };

  // Keyboard visibility: hide footer when keyboard is visible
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

  const goNext = () => setPage((p) => Math.min(3, p + 1));
  const goBack = () => setPage((p) => Math.max(1, p - 1));

  const getVisitsUrl = (baseUrl) => `${baseUrl}/api/visits`;
  const getServiceUrl = (baseUrl, visitId) => `${baseUrl}/api/visits/${visitId}/service`;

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
  if (!image?.uri) {
    console.warn("Image upload skipped: missing image URI");
    return null;
  }

  try {
    const baseUrl = API_BASE;

    const mimeType = getMimeType(image);

    const fileName =
      image.fileName ||
      image.name ||
      image.uri.split("/").pop() ||
      "photo.jpg";

    // Get local image
    const fileResponse = await fetch(image.uri);

    if (!fileResponse.ok) {
      throw new Error(
        `Failed to read image: ${fileResponse.status}`
      );
    }

    const blob = await fileResponse.blob();

    const fileSize =
      image.fileSize ??
      image.size ??
      blob.size;

    // Get presigned S3 URL
    const presignPayload = {
      fileName,
      contentType: mimeType,
      fileSize,
      visitId,
      formType,
      photoType,
    };

    const presignRes = await axios.post(
      `${baseUrl}/api/uploads/presign`,
      presignPayload
    );

    const { uploadUrl, key } = presignRes.data;

    if (!uploadUrl || !key) {
      throw new Error("Invalid presign response");
    }

    // Upload image to S3
    const uploadRes = await fetch(uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": mimeType,
      },
      body: blob,
    });

    if (!uploadRes.ok) {
      throw new Error(
        `S3 upload failed with status ${uploadRes.status}`
      );
    }

    const result = {
      key,
      mimeType,
      fileSize,
      originalName: fileName,
    };

    console.log("Image uploaded successfully:", {
      photoType,
      key,
    });

    return result;
  } catch (err) {
    console.error("Image upload failed:", {
      message: err?.message,
      status: err?.response?.status,
      response: err?.response?.data,
    });

    throw new Error("Image upload failed");
  }
};

  const uploadPhotoArray = async ({
    photos = [],
    visitId,
    formType,
    photoType,
  }) => {
    if (!Array.isArray(photos) || photos.length === 0) {
      return [];
    }

    /*
    * Only upload truly local/new photos.
    * Existing DB/S3 photos must be skipped.
    */
    const photosToUpload = photos.filter(photo => {
      const alreadySaved =
        photo?.id != null ||
        Boolean(photo?.s3_key) ||
        Boolean(photo?.isExisting);

      const hasLocalUri = Boolean(photo?.uri);

      const shouldUpload =
        !alreadySaved &&
        hasLocalUri;

      return shouldUpload;
    });

    if (photosToUpload.length === 0) {
      return [];
    }

    const uploaded = await Promise.all(
      photosToUpload.map(image =>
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
   * Submit a tech-service form to the backend.
   * - Creates visit first, then submits service detail for that visit.
   * - Uses FormData for service detail + optional images.
   */
  const handleSubmit = async ({ isDraft }) => {
    const isEmpty = (v) => v === null || v === undefined || v === "" || v === 0;

    try {
      const baseUrl = API_BASE;

      const [userIdRaw, token] = await Promise.all([
        AsyncStorage.getItem("user_id"),
        AsyncStorage.getItem("token"),
      ]);

      if (!token) throw new Error("Missing auth token");

      const userId = Number(userIdRaw);
      if (!userIdRaw || Number.isNaN(userId)) {
        alert("Missing/invalid user_id. Please log in again.");
        return;
      }

      const headers = buildAuthHeaders(token);

      const kuantitasToSend = 1;
      const lokasiToSend = lokasi?.label ?? lokasi ?? "";

      // Draft validation
      if (isDraft && isEmpty(kuantitasToSend)) {
        alert("Mohon isi kuantitas unit.");
        return;
      }

      // Final-submit validation only
      if (!isDraft) {
        const requiredFields = [
          { value: prodName, label: "Nama Produk" },
          { value: productType, label: "Tipe Produk" },
          { value: serialNum, label: "Serial Number" },
          { value: merkProd, label: "Merk Produk" },
        ];

        const missing = requiredFields.filter((f) => isEmpty(f.value));
        if (missing.length) {
          alert(
            `Please complete required fields:\n${missing
              .map((f) => `• ${f.label}`)
              .join("\n")}`
          );
          return;
        }
      }

      const visitPayload = {
        user_id: userId,
        customer_id: 1,
        visited_at: new Date().toISOString(),
        visit_type: "technician_service",
        latitude: null,
        longitude: null,
        is_draft: Number(isDraft),
      };

      const visitRes = await axios.post(getVisitsUrl(baseUrl), visitPayload, { headers });
      
      const visitId =
        visitRes?.data?.id ??
        visitRes?.data?.data?.id ??
        visitRes?.data?.visit?.id;

      if (!visitId) throw new Error("Visit created but visitId not returned");

      let resolvedProdId = prodId;

      const serialNumbersToSend = serialNum?.trim() ? [serialNum.trim()] : [];
      if (!isDraft && serialNumbersToSend.length === 0) {
        return fail("Serial number wajib diisi.");
      }
     
      //check if user enter product input
      const hasProductInput = 
        Boolean(prodName?.trim()) ||
        Boolean(productType?.trim()) ||
        Boolean(merkProd?.trim()) ||
        serialNumbersToSend.length > 0


      if (!prodExist && hasProductInput) {

        const prodBody = {
          visit_id: visitId,
          serial_numbers: serialNumbersToSend,
          product_name: prodName,
          product_type: productType,
          brand_name: merkProd,
          is_draft: Number(isDraft),
        };

        const result = await getOrCreateProduct(prodBody);
        resolvedProdId = result?.product?.id;
        setProdID(resolvedProdId);
      }

      const serviceDetailPayload = {
        product_id: resolvedProdId,
        customer_name: namaCust,
        unit_quantity: kuantitasToSend,
        customer_contact: kontakCust,
        healthcare_facility_name: lokasiToSend,
        pickup_date: tgl,
        root_cause: masalah,
        resolution_estimate: estimasi,
        issue_description: deskMas,
        corrective_action: koreksi,
        capa_action: Capa,
        
        //image columns 
        device_before_service_photo: null,
        corrective_proof: null,
        capa_action_image: null,
        is_draft: Number(isDraft),
      };

      const [
        uploadedbeforeServicePhotos,
        uploadedCapaImages,
        uploadedCorrectiveImages,
      ] = await Promise.all([
           uploadPhotoArray({
            photos: beforeServicePhotos,
            visitId,
            formType: "technician_service",
            photoType: "before_service",
          }),
          uploadPhotoArray({
            photos: capaImages,
            visitId,
            formType: "technician_service",
            photoType: "capa_image",
          }),
            uploadPhotoArray({
            photos: correctiveImages,
            visitId,
            formType: "technician_service",
            photoType: "corrective_image",
          }),
        ]);

      serviceDetailPayload.before_service_photos = uploadedbeforeServicePhotos
      serviceDetailPayload.capa_images = uploadedCapaImages
      serviceDetailPayload.corrective_images = uploadedCorrectiveImages

      const serviceRes = await axios.post(
        getServiceUrl(baseUrl, visitId),
        serviceDetailPayload,
        {
          headers: {
            ...headers,
            "Content-Type": "application/json",
          },
        }
      );

      console.info("Form upload successful:", serviceRes.status);
      alert(isDraft ? "Draft saved!" : "Form submitted successfully!");
      navigation.goBack();
      return serviceRes.data;

    } catch (err) {
      const payload = err.response?.data ?? err.message ?? err;
      console.error("handleSubmit failed:", payload);
      alert("Failed to submit form. Please try again.");
      throw err;
    }
  };

  const onSubmit = () => handleSubmit({ isDraft: false });
  const onSave = () => handleSubmit({ isDraft: true });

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
        setProductType(data.unit.product_type || "");
        setMerk(data.unit.brand_name || "");
        setProdID(data.unit.product_id || "");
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

  const showBottomBar = !keyboardVisible && !dropdownOpen;
  const rightTitle = page !== 3 ? "Next" : "Submit";
  const leftDisabled = page === 1;

  const handleRightPress = () => {
    if (page < 3) goNext();
    else handleSubmit();
  };

  return (
    <SafeAreaView style={styles.screen}>
      <FormHeader title={"Technician Service"} navigation={navigation} isEdit={isEdit} formId={formId} hasUnsavedChanges={hasUnsavedChanges} />

      <KeyboardAwareScrollView
        contentContainerStyle={styles.scrollContainer}
        enableOnAndroid
        extraScrollHeight={Platform.OS === "ios" ? 20 : 100}
        keyboardOpeningTime={0}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          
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

          {page === 1 && (
            <View style={styles.pageInner}>
              
              <DraftInfoBox backgroundColor="#EEF5FF"/>

              <Text style={styles.sectionTitle}>Detail Produk</Text>
              <InputBox title="Serial Number" value={serialNum} onChangeText={setSerialNum} onEndEditing={onSerialBlur} />
              {prodExist === false && (
                <Text style={{ color: '#6B7280', marginTop: 4 }}>
                  Produk baru — silakan lengkapi detail produk
                </Text>
              )}
              <InputBox title="Nama Produk" value={prodName} onChangeText={setProdName} />
              <InputBox title="Tipe Produk" value={productType} onChangeText={setProductType} />
              <InputBox title="Merk Produk" value={merkProd} onChangeText={setMerk} />
              <InputBox title="Deskripsi Masalah" onChangeText={setDesMas} value={deskMas} />
              <InputBox title="Estimasi Penyelesaian" onChangeText={setEstimasi} value={estimasi} />
              <CameraInput
                images={beforeServicePhotos}
                mode="multiple"
                maxFiles={2}
                title="Foto Alat Sebelum Service Termasuk Serial Number (Wajib)"
                onImagesSelected={setbeforeServicePhotos}
              />
            </View>
          )}

          {page === 2 && (
            <View style={styles.pageInner}>
              <InputBox value={namaCust} title="Nama Customer" onChangeText={setNamaCust} />
              <InputBox value={kontakCust} title="Kontak Customer (No. Telp / Email)" onChangeText={setKontak} />
              <InputBox value={lokasi} title="Nama Faskes" onChangeText={setLokasi} />
              <View style={styles.sectionHeader}>
                <View style={styles.accentBar} />
                <Text style={styles.sectionTitle}>Tanggal Pengambilan/Penerimaan Alat <Text style={{ color: 'red' }}>*</Text></Text>
              </View>
              <DatePicker value={tgl} title="Tanggal Pengambilan/Penerimaan Alat" onConfirm={setDate} />
            </View>
          )}

          {page === 3 && (
            <View style={styles.pageInner}>
              <Text style={styles.sectionTitle}>Service Detail</Text>
              <InputBox value={masalah} title="Penyebab Masalah" onChangeText={setMasalah} />
              <InputBox value={koreksi} title="Koreksi" onChangeText={setKoreksi} />
              <CameraInput mode="multiple" maxFiles={3} images={correctiveImages} title="Bukti Koreksi" onImagesSelected={setCorrectiveImages} />
              <InputBox value={capa} title="Tindakan Koreksi (CAPA)" onChangeText={setCapa} />
              <CameraInput mode="multiple" maxFiles={3} images={capaImages} title="Tindakan Koreksi (CAPA) Foto" onImagesSelected={setCapaImages} />
            </View>
          )}
        </View>
      </KeyboardAwareScrollView>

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
              mode="submit"
              leftTitle="Back"
              rightTitle={rightTitle}
              lastPage={3}
              onLeftPress={goBack}
              onRightPress={handleRightPress}
              leftDisabled={leftDisabled}
              onSave={isEdit ? onSaveUpdate : onSave}
              onSubmit={isEdit ? onSubmitUpdate : onSubmit}
            />
        </View>
        </ImageBackground>
      )}
    </SafeAreaView>
  );
}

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
  progressRow: {
    flexDirection: "column",
    marginBottom: 14,
  },
  stepTextContainer: { marginBottom: 6 },
  stepText: { fontSize: 12, color: "#6b7280" },
  progressBarBackground: {
    height: 6,
    backgroundColor: "#eef2ff",
    width: "100%",
    borderRadius: 6,
    overflow: "hidden",
  },
  progressBarFill: { height: "100%", backgroundColor: PRIMARY },
  pageInner: { marginTop: 6 },
  sectionTitle: { fontSize: 18, fontWeight: "bold", color: "#111827", marginBottom: 10 },
  label: { fontSize: 16, fontWeight: '600', color: '#111827', marginBottom: 10, marginTop: 10 },
  footerContainer: {
    paddingHorizontal: 18,
    paddingBottom: Platform.OS === "ios" ? 18 : 12,
    backgroundColor: "black",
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
  draftHint: {
    color: '#92400E',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
   footerInner: {
    width: '100%',
    paddingHorizontal: 12,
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
  footerImage: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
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
  progressSegment: {
  flex: 1,
  height: 8,
  backgroundColor: '#E8EEF8',
  borderRadius: 10,
},
progressSegmentActive: {
  backgroundColor: '#2F6BFF',
},
 progressContainer: {
  flexDirection: 'row',
  gap: 8, // or marginRight on each segment if your RN version doesn't support gap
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
});
