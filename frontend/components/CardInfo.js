/**
 * CardInfo.js
 *
 * Main changes:
 * - controlled by canEdit prop from previous screen/tabs
 * - multiple customer contacts support
 * - customer_contacts shown as editable rows (nama + jabatan)
 * - save button only shown if canEdit === true
 */
import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Alert,
  Platform, Image,
  ImageBackground
} from 'react-native';
import {DetailIcon, InfoTable} from './DetailSectionCard';
import DetailSectionCard from './DetailSectionCard';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import CameraInput from './CameraInput';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import API_BASE from '../config/api';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import * as XLSX from "xlsx";
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from "expo-sharing";
import { set } from 'date-fns';
import DetailHeader from '../assets/detail_header.png'
// import CardInfoBg from '../assets/card_info_bg.png'
import TopPattern from '../assets/topPattern.png';
import BottomWave from '../assets/bottomWave2.png';

import imageUrl1 from '../assets/card_info_bg.png';

const photoGroups = [
  {
    title: 'Product Photos',
    photos: [
      { id: 1, uri: imageUrl1 },
      { id: 2, uri: imageUrl1 },
    ],
  },
  {
    title: 'Location Photos',
    photos: [
      { id: 3, uri: imageUrl1 },
      { id: 4, uri: imageUrl1 },
      { id: 5, uri: imageUrl1 },
    ],
  },
];

/* ------------------------------------------------------------------
 * Constants
 * ------------------------------------------------------------------ */

/**
 * Maps each visit type to the image fields that belong to that form.
 * This helps the component know which fields should be treated as images.
 */
const IMAGE_FIELDS_BY_TYPE = {
  sales: ['visit_documentation'],
  technician_activity: ['selfie_photo', 'attendance_document_photo'],
  technician_service: [
    'corrective_proof',
    'capa_action_image',
    'device_before_service_photo',
  ],
};

/**
 * Default empty customer contact object.
 * Used when there is no contact yet or when adding a new blank row.
 */
const EMPTY_CONTACT = { nama: '', jabatan: '' };

/**
 * Converts customer_contacts from whatever format comes from backend
 * into a clean array of objects: [{ nama, jabatan }].
 *
 * Handles:
 * - null / undefined
 * - already-an-array
 * - JSON string from DB
 */
const parseCustomerContacts = (value) => {
  if (!value) return [{ ...EMPTY_CONTACT }];

  if (Array.isArray(value)) {
    return value.length
      ? value.map((item) => ({
          nama: item?.nama ?? '',
          jabatan: item?.jabatan ?? '',
        }))
      : [{ ...EMPTY_CONTACT }];
  }

  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed) && parsed.length) {
        return parsed.map((item) => ({
          nama: item?.nama ?? '',
          jabatan: item?.jabatan ?? '',
        }));
      }
    } catch (err) {
      console.warn('Failed to parse customer_contacts:', err);
    }
  }

  return [{ ...EMPTY_CONTACT }];
};

/**
 * Cleans customer contacts before sending to backend.
 * - trims spaces
 * - removes completely empty rows
 *
 * This prevents saving useless blank contacts.
 */
const cleanCustomerContacts = (contacts = []) => {
  return contacts
    .map((item) => ({
      nama: item?.nama?.trim?.() ?? '',
      jabatan: item?.jabatan?.trim?.() ?? '',
    }))
    .filter((item) => item.nama || item.jabatan);
};

/* ------------------------------------------------------------------
 * Component
 * ------------------------------------------------------------------ */

export default function CardInfo(props) {
  const insets = useSafeAreaInsets();

  const {
    route,
    navigation,
    data: dataProp,
    onSave,
    onCancel,
    uploadingHost: uploadingHostProp,
    formTypeColor,
    canEdit: canEditProp,
  } = props;

  const data = dataProp ?? route?.params?.data ?? null;

  /**
   * Determines whether the current screen should allow editing.
   * Falls back to route params if prop is not explicitly passed.
   */
  const canEdit = canEditProp ?? route?.params?.canEdit ?? false;

  const apiHost = API_BASE;

  /**
   * local = editable copy of the form record
   * saving = shows loading spinner while saving
   * showDatePickerKey = stores which date field is currently open
   * resolvedImageUrls = stores signed URLs or local preview URIs for image fields
   * loadingImages = spinner while existing images are being resolved
   * customerContacts = editable list of contacts shown in UI
   */
  const [local, setLocal] = useState(data ? { ...data } : null);
  const [saving, setSaving] = useState(false);
  const [showDatePickerKey, setShowDatePickerKey] = useState(null);
  const [resolvedImageUrls, setResolvedImageUrls] = useState({});
  const [loadingImages, setLoadingImages] = useState(false);
  const [customerContacts, setCustomerContacts] = useState([{ ...EMPTY_CONTACT }]);
  const [loadingPhotoIds, setLoadingPhotoIds] = useState({});
  const [photoExportLinks, setphotoExportLinks] = useState([]);

  /**
   * Safe fallback for onSave.
   * If parent does not pass one, this becomes a no-op async function.
   */
  const safeOnSave = onSave || (async () => {});

  /**
   * Safe fallback for onCancel.
   * If parent does not pass one, it simply goes back in navigation.
   */
  const safeOnCancel =
    onCancel ||
    (() => {
      if (navigation && navigation.goBack) navigation.goBack();
    });

  /**
   * Whenever the source data changes, reset:
   * - local editable record
   * - customer contacts list
   */
  useEffect(() => {
    const nextLocal = data ? { ...data } : null;
    setLocal(nextLocal);
    setCustomerContacts(parseCustomerContacts(nextLocal?.customer_contacts));
  }, [data]);

  /* -------------------------
   * Small helper utilities
   * ------------------------- */

  /**
   * Returns true if a field name looks like an image field
   * based on its key name alone.
   */
  const isImageKey = useCallback(
    (k) => /foto|dokumentasi|selfie|bukti|proof|image|photo/i.test(k),
    []
  );

  /**
   * Returns true if a field is explicitly listed in IMAGE_FIELDS_BY_TYPE.
   * This is more reliable than checking key names alone.
   */
  const isKnownImageField = useCallback((k) => {
    return Object.values(IMAGE_FIELDS_BY_TYPE).some((fields) => fields.includes(k));
  }, []);

  /**
   * Returns true if the value looks like an S3 key stored in DB,
   * rather than a full image URL.
   */
  // const isLikelyS3Key = useCallback((value) => {
  //   if (!value || typeof value !== 'string') return false;
  //   if (value.startsWith('http://') || value.startsWith('https://')) return false;
  //   return true;
  // }, []);

  /**
   * Returns the image field list for the given visit type.
   * Example: sales -> ['visit_documentation']
   */
  // const getImageFieldsForType = useCallback((visitType) => {
  //   return IMAGE_FIELDS_BY_TYPE[visitType] || [];
  // }, []);

  /**
   * Requests a signed image URL from backend for an S3 object key.
   * Used so private images can be viewed in the app.
   */
  const getSignedImageUrl = useCallback(
    async (key) => {
      try {
        const token = await AsyncStorage.getItem('token');

        const response = await fetch(
          `${apiHost}/api/uploads/image?key=${encodeURIComponent(key)}`,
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
    [apiHost]
  );

  
  /**
   * Resolves all existing image fields for the current record.
   *
   * Handles 3 cases:
   * - newly selected local image -> use local URI
   * - already full URL -> use directly
   * - S3 key from DB -> request signed URL from backend
   */
  const resolveExistingImages = useCallback(
    async (obj) => {
      if (!Array.isArray(obj?.photos) || obj.photos.length === 0) {
        setResolvedImageUrls({});
        return;
      }

      setLoadingImages(true);

      try {
        const nextImageUrls = {};

        for (const photo of obj.photos) {
          if (!photo?.s3_key) continue;

          const signedUrl = await getSignedImageUrl(photo.s3_key);

          if (signedUrl) {
            nextImageUrls[photo.id] = signedUrl;
          }
        }

        setResolvedImageUrls(nextImageUrls);
      } catch (err) {
        console.error('resolveExistingImages failed:', err?.message || err);
        setResolvedImageUrls({});
      } finally {
        setLoadingImages(false);
      }
    },
  [getSignedImageUrl]
);

  /**
   * Whenever the active local record changes, refresh image previews.
   */
  useEffect(() => {
    if (!local) {
      setResolvedImageUrls({});
      return;
    }

    resolveExistingImages(local);
  }, [local?.id, local?.visit_type, resolveExistingImages]);

  /**
   * Read-only fields specific to sales form detail.
   */
  const READ_ONLY_SALES_FIELDS = new Set([
    'visit_id',
    'is_draft',
    'visit_form_type',
  ]);

  /**
   * Read-only fields specific to technician activity detail.
   */
  const READ_ONLY_ACTIVITY_FIELDS = new Set([
    'visit_id',
    'is_draft',
    'product_id',
  ]);

  /**
   * Visit header fields that are allowed to be updated separately.
   * These go to /visit patch instead of detail patch.
   */
  const VISIT_EDITABLE_FIELDS = new Set([
    'latitude',
    'longitude',
    'note',
  ]);

  /**
   * General visit-level fields that should never be editable in this screen.
   */
  const READ_ONLY_VISIT_FIELDS = new Set([
    'id',
    'user_id',
    'customer_id',
    'visited_at',
    'visit_type',
    'is_draft',
    'sales_category',
    'created_at',
    'updated_at',
    'visit_id',
    'product_id',
  ]);

  /**
   * Fields completely hidden from UI.
   */
  const HIDDEN_FIELDS = new Set([
    'deleted_at',
    'form_type',
    'device_before_service_photo',
    'corrective_proof',
    'capa_action_image',
    'selfie_photo',
    'attendance_document_photo',
    'visit_documentation',
    'visit_purpose',
    'visit_status',
  ]);

  /**
   * Combined set of all fields that should be shown as read-only.
   */
  const READ_ONLY_FIELDS = new Set([
    ...READ_ONLY_VISIT_FIELDS,
    ...READ_ONLY_ACTIVITY_FIELDS,
    ...READ_ONLY_SALES_FIELDS,
  ]);

  /**
   * Returns true if a field should be displayed as read-only.
   */
  const isReadOnlyKey = useCallback((k) => READ_ONLY_FIELDS.has(k), []);

  /**
   * Returns true if a field should be hidden completely.
   */
  const isHiddenKey = useCallback((k) => HIDDEN_FIELDS.has(k), []);

  /**
   * Converts snake_case field names into readable labels.
   * Example: customer_contacts -> Customer Contacts
   */
  const titleCase = (raw = '') =>
    raw
      .replace(/_/g, ' ')
      .split(' ')
      .filter(Boolean)
      .map((w) => w[0].toUpperCase() + w.slice(1))
      .join(' ');

  /**
   * Fields that should be skipped if their value is null or blank.
   */
  const SKIP_IF_NULL = useMemo(
    () => new Set(['nama_user', 'jabatan_user', 'users_json', 'status_kunjungan', 'sales_category' ]),
    []
  );

  /**
   * Renders a list of users_json in a readable card format.
   */
  const renderUsersField = (users) => {
    if (!Array.isArray(users) || users.length === 0) return null;

    return (
      <View style={styles.row}>
        <Text style={styles.label}>User yang Dikunjungi</Text>

        {users.map((u, i) => (
          <View
            key={i}
            style={{
              backgroundColor: '#FBFBFC',
              borderRadius: 10,
              padding: 12,
              marginBottom: 8,
              borderWidth: 1,
              borderColor: '#EEF2F6',
            }}
          >
            <Text style={{ fontWeight: '600', color: '#111827' }}>
              {i + 1}. {u.nama || '-'}
            </Text>
            <Text style={{ color: '#6B7280', marginTop: 4 }}>
              Jabatan: {u.jabatan || '-'}
            </Text>
          </View>
        ))}
      </View>
    );
  };

  /**
   * Visit types where latitude/longitude are null should not be shown.
   */
  const HIDE_LAT_LNG_VISIT_TYPES = new Set([
    'technician_activity',
    'technician_service',
    'sales_category'
  ]);

  const formatLabel = (text) => {
    if (text == null) return '-';

    return text
      .replace(/_/g, ' ')
      .replace(/\b\w/g, char => char.toUpperCase());
  };

  const renderDetailSections = () => {
    if (!local) return null;

    if (local.visit_type === 'technician_service') {
      return (
        <>
          <DetailSectionCard
            title="BASIC INFORMATION"
            icon={<DetailIcon name="information-circle-outline" />}
            type="info"
            data={[
              { label: 'Form Type', value: getFormTitle(local.visit_type) },
              { label: 'Visit Date', value: formatAnyDate(local.visited_at) },
              { label: 'Note', value: local.note },
              { label: 'Pickup Date', value: formatAnyDate(local.pickup_date) },
            ]}
          />

          <DetailSectionCard
            title="LOCATION DETAILS"
            icon={<DetailIcon name="location-outline" />}
            type="info"
            data={[
              { label: 'Hospital Name', value: local.healthcare_facility_name},
              { label: 'Customer Contact', value: local.customer_contact  },
              { label: 'Customer Name', value: local.customer_name },
            ]}
          />

           <DetailSectionCard
            title="SERVICE DETAILS"
            icon={<DetailIcon name="construct-outline" />}
            type="info"
            data={[
              { label: 'Issue', value: local.issue_description },
              { label: 'Root Cause', value: local.root_cause },
              { label: 'Corrective Action', value: local.corrective_action },
              { label: 'CAPA Action', value: local.capa_action },
              { label: 'Resolution Estimate', value: local.resolution_estimate },
            ]}
          />

          <DetailSectionCard
            title="PRODUCTS & SERIAL NUMBERS"
            icon={<DetailIcon name="cube-outline" />}
            type="info"
            data={[
              { label: 'Product', value: local.product_name },
              { label: 'Brand', value: local.brand_name },
              { label: 'Product Type', value: local.product_type },
              { label: 'Quantity', value: local.unit_quantity },
              {
                label: 'Serial Numbers',
                value: local.serial_numbers
                  ? local.serial_numbers.split(',').map(s => s.trim())
                  : [],
              }
            ]}
          />

           <DetailSectionCard
            title="PHOTOS"
            icon={<DetailIcon name="images-outline" />}
            type="photos"
            data={buildDetailPhotoGroups()}
          />
        </>
      );
    } else if (local.visit_type === 'technician_activity') {
        
          return (
            <>
              <DetailSectionCard
                title="BASIC INFORMATION"
                icon={<DetailIcon name="information-circle-outline" />}
                type="info"
                data={[
                  { label: 'Form Type', value: getFormTitle(local.visit_type) },
                  { label: 'Visit Date', value: formatAnyDate(local.visited_at) },
                  { label: 'Note', value: local.note },
                ]}
              />

              <DetailSectionCard
                title="TEAM DETAILS"
                icon={<DetailIcon name="people-outline" />}
                type="info"
                data={[
                  { label: 'Technician Name', value: local.technician_name},
                  { label: 'Additional Technicians', value: local.additional_technicians},
                ]}
              />

              <DetailSectionCard
                title="LOCATION DETAILS"
                icon={<DetailIcon name="location-outline" />}
                type="info"
                data={[
                  { label: 'Hospital Name', value: local.location_name},
                  { label: 'Customer Contact', value: local.location_address  },
                ]}
              />

               <DetailSectionCard
                title="ACTIVITY DETAILS"
                icon={<DetailIcon name="construct-outline" />}
                type="info"
                data={[
                  { label: 'Activity Purpose', value: local.activity_purpose},
                  { label: 'Activity Notes', value: local.activity_notes},
                  { label: 'Official Report Number', value: local.official_report_number},
                ]}
              />

              <DetailSectionCard
                title="PRODUCTS & SERIAL NUMBERS"
                icon={<DetailIcon name="cube-outline" />}
                type="info"
                data={[
                  { label: 'Product', value: local.product_name },
                  { label: 'Brand', value: local.brand_name },
                  { label: 'Product Type', value: local.product_type },
                  { label: 'Quantity', value: local.unit_quantity },
                  {
                    label: 'Serial Numbers',
                    value: local.serial_numbers
                      ? local.serial_numbers.split(',').map(s => s.trim())
                      : [],
                  }
                ]}
              />

              <DetailSectionCard
                title="PHOTOS"
                icon={<DetailIcon name="images-outline" />}
                type="photos"
                data={buildDetailPhotoGroups()}
              />
            </>
          );

        } else {

        return(
          <>
            <DetailSectionCard
              title="BASIC INFORMATION"
              icon={<DetailIcon name="information-circle-outline" />}
              type="info"
              data={[
                { label: 'Form Type', value: getFormTitle(local.visit_type) },
                { label: 'Visit Date', value: formatAnyDate(local.visited_at) },
                { label: 'Sales Category', value: formatLabel(local.sales_category)},
                { label: 'Note', value: local.note },
              ]}
            />

            <DetailSectionCard
                title="LOCATION DETAILS"
                icon={<DetailIcon name="location-outline" />}
                type="info"
                data={[
                  { label: 'Region', value: formatLabel(local.region)},
                  { label: 'Hospital Name', value: local.location_name},
                  { label: 'Customer Contact', value: local.location_address  },
                  { label: 'Latitude', value: local.latitude },
                  { label: 'Longitude', value: local.longitude },
                ]}
              />

               <DetailSectionCard
                title="SALES DETAILS"
                icon={<DetailIcon name="business-outline" />}
                type="info"
                data={[
                  { label: 'Sales Name', value: formatLabel(local.sales_name)},
                ]}
              />

              {local.sales_category === 'non_healthcare' ? null : (
                <DetailSectionCard
                  title="CUSTOMER CONTACTS"
                  icon={<DetailIcon name="people-outline" />}
                  type="contacts"
                  data={local.customer_contacts || []}
                />
              )}

              <DetailSectionCard
                title="PHOTOS"
                icon={<DetailIcon name="images-outline" />}
                type="photos"
                data={buildDetailPhotoGroups()}
              />
          </>)
    }
  }

  /**
   * Builds the final ordered list of fields to render on screen.
   * Also filters out hidden/blank fields and preserves some priority order.
   */
  const safeKeys = useMemo(() => {
    if (!local) return [];

    // console.log(local.visit_type)

    const priority = [
      'nama_lokasi',
      'nama_customer',
      'nama_sales',
      'nama_teknisi',
      'region',
      'alamat_lokasi',
      'tanggal_aktivitas',
      'tanggal_pengambilan',
    ];

    const keys = Object.keys(local);

    const ordered = [
      ...priority.filter((k) => keys.includes(k)),
      ...keys.filter((k) => !priority.includes(k)),
    ];

    const filtered = ordered.filter((k) => {
      if (isHiddenKey(k)) return false;
      if (k === 'customer_contacts') return true;

      const visitType = local?.visit_type;

      if (
        HIDE_LAT_LNG_VISIT_TYPES.has(visitType) &&
        (k === 'latitude' || k === 'longitude')
      ) {
        return false;
      }

      if (SKIP_IF_NULL.has(k)) {
        const v = local[k];
        if (v === null || typeof v === 'undefined') return false;
        if (typeof v === 'string' && v.trim() === '') return false;
      }

      if (isReadOnlyKey(k)) return true;

      return true;
    });

    return filtered;
  }, [local, isReadOnlyKey, isHiddenKey, SKIP_IF_NULL]);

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

  const getPhotoTypeFromFieldName = (fieldName) => {
    const map = {
      visitDocPhotos: 'visit_documentation',
      attendancePhotos: 'attendance',
      serialNumberPhotos: 'serial_number',
      activityPhotos: 'activity',
    };

    return map[fieldName] || fieldName;
  };

  /**
   * Uploads newly selected images to S3 through a backend presign flow.
   *
   * Flow:
   * 1. Find image fields with __new flag
   * 2. Ask backend for presigned URL
   * 3. Upload blob directly to S3
   * 4. Replace local image object with stored S3 key
   */
   const uploadNewImages = useCallback(
      async (obj) => {
        const updated = { ...obj };

        const imageKeys = Object.keys(updated).filter((k) => {
          const value = updated[k];

          if (!(isImageKey(k) || isKnownImageField(k))) return false;
          if (!value) return false;

          const images = Array.isArray(value) ? value : [value];

          return images.some((img) => img?.__new && img?.uri);
        });

        if (imageKeys.length === 0) return updated;

      const uploadSingleImage = async (image, fieldName) => {
            const token = await AsyncStorage.getItem('token');

            const mimeType = getMimeType(image);

            const fileName =
              image.fileName ||
              image.name ||
              image.uri?.split('/').pop() ||
              `upload_${Date.now()}.jpg`;

            const localFileResp = await fetch(image.uri);
            const blob = await localFileResp.blob();

            const fileSize = image.fileSize ?? image.size ?? blob.size;

            const photoType = image.photo_type || getPhotoTypeFromFieldName(fieldName);

            const visitId = obj.id || obj.visit_id;
            const visitType = obj.visit_type;

            const presignResp = await fetch(`${apiHost}/api/uploads/presign`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
              },
              body: JSON.stringify({
                fileName,
                contentType: mimeType,
                fileSize,
                visitId,
                formType: visitType,
                photoType,
              }),
            });

            const presignJson = await presignResp.json();

            if (!presignResp.ok) {
              throw new Error(
                presignJson?.message ||
                  `Failed to create presigned upload (${presignResp.status})`
              );
            }

            const uploadUrl = presignJson.uploadUrl;
            const uploadedKey = presignJson.key;

            if (!uploadUrl || !uploadedKey) {
              throw new Error('Presign response missing uploadUrl or key');
            }

            const s3UploadResp = await fetch(uploadUrl, {
              method: 'PUT',
              headers: {
                'Content-Type': mimeType,
              },
              body: blob,
            });

            if (!s3UploadResp.ok) {
              throw new Error(`S3 upload failed (${s3UploadResp.status})`);
            }

            return {
              visit_id: Number(visitId),
              form_type: visitType,
              photo_type: photoType,
              s3_key: uploadedKey,
              original_name: fileName,
              mime_type: mimeType,
              file_size: fileSize,
            };
          };

        await Promise.all(
          imageKeys.map(async (fieldName) => {
            const value = updated[fieldName];
            const images = Array.isArray(value) ? value : [value];

            const uploadedImages = await Promise.all(
              images.map(async (img) => {
                if (img?.__new && img?.uri) {
                  return uploadSingleImage(img, fieldName);
                }
                return img;
              })
            );
            updated[fieldName] = uploadedImages;
          })
        );

        return updated;
      },
      [apiHost, isImageKey, isKnownImageField]
    );

  /* -------------------------
   * Customer contacts handlers
   * ------------------------- */

  /**
   * Updates one field (nama or jabatan) for one customer contact row.
   */
  const handleCustomerContactChange = (index, field, value) => {
    if (!canEdit) return;

    setCustomerContacts((prev) => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        [field]: value,
      };
      return updated;
    });
  };

  /**
   * Adds a new blank customer contact row to the form.
   */
  const handleAddCustomerContact = () => {
    if (!canEdit) return;
    setCustomerContacts((prev) => [...prev, { ...EMPTY_CONTACT }]);
  };

  /**
   * Removes one customer contact row by index.
   * Keeps at least one blank row so the UI never fully disappears.
   */
  const handleRemoveCustomerContact = (index) => {
    if (!canEdit) return;

    setCustomerContacts((prev) => {
      if (prev.length === 1) return [{ ...EMPTY_CONTACT }];
      return prev.filter((_, i) => i !== index);
    });
  };

  /* -------------------------
   * Render helpers
   * ------------------------- */

  /**
   * Renders a standard label for a field.
   * Can optionally show a required asterisk.
   */
  const renderLabel = (key, required = false) => {
    const labelColor = formTypeColor || styles.label.color || '#1E40AF';
    return (
      <View style={styles.labelRow}>
        <Text style={[styles.label, { color: labelColor }]}>{titleCase(key)}</Text>
        {required && <Text style={styles.required}> *</Text>}
      </View>
    );
  };

  /**
   * Formats field values for read-only display.
   * Handles:
   * - date formatting
   * - customer_contacts pretty formatting
   * - default string conversion
   */
  const formatDisplayValue = (key, value) => {
    if (value == null) return '';

    if (
      /tanggal|date|visited_at|created_at|updated_at/i.test(key) &&
      typeof value === 'string'
    ) {
      const d = new Date(value);

      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleString('id-ID', {
          year: 'numeric',
          month: 'long',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        });
      }
    }

    if (key === 'customer_contacts') {
      try {
        const parsed = parseCustomerContacts(value);
        return parsed.map((c, i) => `${i + 1}. ${c.nama || '-'} (${c.jabatan || '-'})`).join('\n');
      } catch {
        return String(value);
      }
    }

    return String(value);
  };

  /**
   * Renders a single read-only field in a styled box.
   */
  const renderReadOnly = (key, value) => (
    <View key={key} style={styles.row}>
      {renderLabel(key)}
      <View style={styles.readOnlyBox}>
        <Text style={styles.readOnlyText}>{formatDisplayValue(key, value)}</Text>
      </View>
    </View>
  );

  /**
   * Renders a normal editable text input field.
   * Automatically becomes non-editable if canEdit is false.
   */
  const renderTextField = (key) => (
    <View key={key} style={styles.row}>
      <Text style={styles.label}>{titleCase(key)}</Text>
      <TextInput
        value={local[key] != null ? String(local[key]) : ''}
        onChangeText={(t) => {
          if (!canEdit) return;
          setLocal((prev) => ({ ...prev, [key]: t }));
        }}
        style={[
          styles.formInput,
          !canEdit && styles.disabledInput,
        ]}
        multiline={key.length > 12 || key.includes('note') || key.includes('keterangan')}
        placeholder={titleCase(key)}
        placeholderTextColor="#9CA3AF"
        editable={canEdit}
      />
    </View>
  );

  /**
   * Renders a date field.
   * Tapping opens the date picker if editing is allowed.
   */
  const renderDateField = (key) => {
    const dateVal = local[key] ? new Date(local[key]) : null;
    return (
      <View key={key} style={styles.row}>
        <Text style={styles.label}>{titleCase(key)}</Text>
        <TouchableOpacity
          onPress={() => {
            if (!canEdit) return;
            setShowDatePickerKey(key);
          }}
          style={[styles.formInput, !canEdit && styles.disabledInput]}
          activeOpacity={canEdit ? 0.7 : 1}
        >
          <Text style={styles.inputText}>
            {dateVal ? dateVal.toISOString().slice(0, 10) : 'Select date'}
          </Text>
        </TouchableOpacity>

        {canEdit && showDatePickerKey === key && (
          <DateTimePicker
            value={dateVal || new Date()}
            mode="date"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={(e, picked) => {
              setShowDatePickerKey(null);
              if (picked) {
                setLocal((p) => ({ ...p, [key]: picked.toISOString().slice(0, 10) }));
              }
            }}
          />
        )}
      </View>
    );
  };

  const allowedPhotoTypes = [
    'activity',
    'attendance',
    'serial_number',
    'before_service',
    'capa_action_image',
    'corrective_proof',
    'visit_documentation',
  ];

  const PHOTO_TYPES_BY_FORM = {
  sales: ['visit_documentation'],

  technician_activity: [
    'activity',
    'attendance',
    'serial_number',
  ],

  technician_service: [
    'before_service',
    'capa_action_image',
    'corrective_proof',
  ],
};

const PHOTO_GROUPS = {
  before_service: 'Before Service Photos',
  capa_action_image: 'CAPA Action Photos',
  corrective_proof: 'Corrective Proof Photos',
  visit_documentation: 'Visit Documentation Photos',
  activity: 'Activity Photos',
  attendance: 'Attendance Photos',
  serial_number: 'Serial Number Photos',
};

const buildDetailPhotoGroups = () => {
  const groupedPhotos = groupPhotosByType(local.photos || []);
  const allowedTypes = getAllowedPhotoTypesForForm(local);

  return allowedTypes
    .map(type => ({
      title: PHOTO_GROUPS[type] || titleCase(type),
      photos: (groupedPhotos[type] || []).map(photo => ({
        id: photo.id,
        uri: resolvedImageUrls[photo.id],
      })),
    }))
    .filter(group => group.photos.length > 0);
};

const getAllowedPhotoTypesForForm = (obj) => {
  const formType =
    obj?.visit_type ||
    obj?.form_type ||
    obj?.photos?.[0]?.form_type;

  return PHOTO_TYPES_BY_FORM[formType] || [];
};

const groupPhotosByType = (photos = []) => {
  return photos.reduce((acc, photo) => {
    const type = photo.photo_type || 'unknown';

    if (!acc[type]) acc[type] = [];
    acc[type].push(photo);

    return acc;
  }, {});
};


const getPhotoLimit = (photoType) => {
  const allLimits = {
    ...PHOTO_LIMITS,
    ...PHOTO_LIMITS_SERVICE,
    ...PHOTO_LIMITS_SALES,
  };

  return allLimits[photoType] ?? 1;
};

const PHOTO_LIMITS = {
  activity: 2,
  attendance: 5,
  serial_number: 20,
};

const PHOTO_LIMITS_SERVICE = {
  before_service: 2,
  capa_action_image: 3,
  corrective_proof: 3,
};

const PHOTO_LIMITS_SALES = {
  visit_documentation: 1 
}


const renderPhotoGroups = () => {
  const groupedPhotos = groupPhotosByType(local.photos || []);
  const allowedTypes = getAllowedPhotoTypesForForm(local);

  return allowedTypes.map((photoType) => {
    const photos = groupedPhotos[photoType] || [];

    const limit = getPhotoLimit(photoType);
    const canAddMore = photos.length < limit;

    if (!photos.length && !canEdit) return null;

    // console.log('check photos: ', photos)

    return (
      <View key={photoType} style={styles.row}>
        <Text style={styles.label}>{titleCase(photoType)}</Text>

        {photos.map((photo) => {
          const uri = resolvedImageUrls[photo.id] || null;

          return (
            <View key={photo.id} style={{ marginBottom: 12 }}>
             <View style={styles.imageFieldBoxOld}>
              {canEdit ? (
                <CameraInput
                  title={'none'}
                  image={uri}
                  disabled={!canEdit}
                  onImageSelected={(asset) => {
                    if (!canEdit) return;
                    if (!asset) return;

                    setLocal((prev) => ({
                      ...prev,
                      photos: (prev.photos || []).map((p) =>
                        p.id === photo.id
                          ? {
                              ...p,
                              __new: true,
                              uri: asset.uri,
                              fileName:
                                asset.fileName ||
                                asset.original_name ||
                                asset.name ||
                                'photo.jpg',
                              type: asset.mimeType || asset.type || 'image/jpeg',
                            }
                          : p
                      ),
                    }));

                    setResolvedImageUrls((prev) => ({
                      ...prev,
                      [photo.id]: asset.uri,
                    }));
                  }}
                />
              ) : !uri ? (
                <ActivityIndicator
                  style={{ height: 260, justifyContent: 'center' }}
                  size="small"
                />
              ) : (
                <View style={styles.imageWrapper}>
                  {loadingPhotoIds[photo.id] && (
                    <ActivityIndicator
                      style={styles.imageLoader}
                      size="small"
                    />
                  )}

                  <Image
                    source={{ uri }}
                    style={styles.readOnlyImage}
                    resizeMode="contain"
                    progressiveRenderingEnabled
                    fadeDuration={150}
                    onLoadStart={() => {
                      setLoadingPhotoIds((prev) => ({
                        ...prev,
                        [photo.id]: true,
                      }));
                    }}
                    onLoadEnd={() => {
                      setLoadingPhotoIds((prev) => ({
                        ...prev,
                        [photo.id]: false,
                      }));
                    }}
                    onError={() => {
                      setLoadingPhotoIds((prev) => ({
                        ...prev,
                        [photo.id]: false,
                      }));
                    }}
                  />
                </View>
              )}
            </View>

              {loadingImages && !uri ? (
                <ActivityIndicator style={{ marginTop: 8 }} />
              ) : null}

              {canEdit && (
                <TouchableOpacity
                  onPress={() => {
                    setLocal((prev) => ({
                      ...prev,
                      photos: (prev.photos || []).filter(
                        (p) => p.id !== photo.id
                      ),
                    }));

                    setResolvedImageUrls((prev) => {
                      const next = { ...prev };
                      delete next[photo.id];
                      return next;
                    });
                  }}
                  style={[styles.smallBtn, { marginTop: 8 }]}
                >
                  <Text style={styles.smallBtnText}>Remove</Text>
                </TouchableOpacity>
              )}
            </View>
          );
        })}

        {canEdit && canAddMore && (
          <View style={styles.imageFieldBoxOld}>
            <CameraInput
              title={`Add ${titleCase(photoType)}`}
              image={null}
              disabled={!canEdit}
              onImageSelected={(asset) => {
                if (!canEdit) return;
                if (!asset) return;

                const tempId = `new-${Date.now()}-${Math.random()}`;

                const newPhoto = {
                  id: tempId,
                  __new: true,
                  photo_type: photoType,
                  uri: asset.uri,
                  fileName:
                    asset.fileName ||
                    asset.original_name ||
                    asset.name ||
                    'photo.jpg',
                  type: asset.mimeType || asset.type || 'image/jpeg',
                };

                setLocal((prev) => ({
                  ...prev,
                  photos: [...(prev.photos || []), newPhoto],
                }));

                setResolvedImageUrls((prev) => ({
                  ...prev,
                  [tempId]: asset.uri,
                }));
              }}
            />
          </View>
        )}
      </View>
    );
  });
};

  /**
   * Renders the customer_contacts section.
   * - read-only mode shows formatted text
   * - edit mode shows repeatable input rows
   */
  const renderCustomerContactsField = () => {
    if (!canEdit) {
      return renderReadOnly('customer_contacts', customerContacts);
    }

    return (
      <View key="customer_contacts" style={styles.row}>
        <Text style={styles.label}>Customer Contacts</Text>

        {customerContacts.map((contact, index) => (
          <View key={`contact-${index}`} style={styles.contactCard}>
            <Text style={styles.contactTitle}>Contact {index + 1}</Text>

            <TextInput
              value={contact.nama}
              onChangeText={(text) =>
                handleCustomerContactChange(index, 'nama', text)
              }
              style={styles.formInput}
              placeholder="Nama"
              placeholderTextColor="#9CA3AF"
              editable={canEdit}
            />

            <TextInput
              value={contact.jabatan}
              onChangeText={(text) =>
                handleCustomerContactChange(index, 'jabatan', text)
              }
              style={styles.formInput}
              placeholder="Jabatan"
              placeholderTextColor="#9CA3AF"
              editable={canEdit}
            />

            <TouchableOpacity
              onPress={() => handleRemoveCustomerContact(index)}
              style={styles.removeContactBtn}
            >
              <Text style={styles.removeContactText}>Remove Contact</Text>
            </TouchableOpacity>
          </View>
        ))}

        <TouchableOpacity
          onPress={handleAddCustomerContact}
          style={styles.addContactBtn}
        >
          <Text style={styles.addContactText}>+ Add Contact</Text>
        </TouchableOpacity>
      </View>
    );
  };

  /**
   * Main field router.
   * Chooses how each field should be rendered:
   * - hidden
   * - customer contacts custom section
   * - read-only
   * - image
   * - date
   * - standard text field
   */
  const renderField = (key) => {
      // console.log('FIELD:', key);
      // console.log('VALUE:', local[key]);
      // console.log('TYPE:', typeof local[key]);
    if (isHiddenKey(key)) return null;

    // photos handled separately
    if (key === 'photos') return null;

    if (key === 'customer_contacts') {
      return renderCustomerContactsField();
    }

    if (isReadOnlyKey(key)) {
      return renderReadOnly(key, local[key]);
    }

    if (/tanggal|date/i.test(key)) {
      return renderDateField(key);
    }

    return renderTextField(key);
  };

  const getFormType = (obj) => {
  return (
    obj.visit_type ||
    obj.form_type ||
    obj.photos?.[0]?.form_type ||
    null
  );
};

const buildPhotoSyncPayload = (originalData, updatedData) => {
  const oldPhotos = Array.isArray(originalData?.photos)
    ? originalData.photos.filter(Boolean)
    : [];

  const newPhotosState = Array.isArray(updatedData?.photos)
    ? updatedData.photos.filter(Boolean)
    : [];

  const oldPhotoIds = new Set(
    oldPhotos
      .map((photo) => photo?.id)
      .filter((id) => id !== null && id !== undefined)
  );

  const currentExistingPhotoIds = new Set(
    newPhotosState
      .filter((photo) => !photo?.__new)
      .map((photo) => photo?.id)
      .filter((id) => id !== null && id !== undefined)
  );

  const delete_photo_ids = [...oldPhotoIds].filter(
    (id) => !currentExistingPhotoIds.has(id)
  );

  const visitId = updatedData?.id || updatedData?.visit_id;
  const formType = updatedData?.visit_type || updatedData?.form_type;

  const new_photos = newPhotosState
    .filter((photo) => photo?.__new || photo?.s3_key)
    .map((photo) => ({
      visit_id: Number(visitId),
      form_type: formType,
      photo_type: photo.photo_type,
      s3_key: photo.s3_key,
      original_name: photo.original_name || photo.fileName || photo.name,
      mime_type: photo.mime_type || photo.type || photo.mimeType,
      file_size: photo.file_size || photo.fileSize || photo.size,
    }))
    .filter((photo) => photo.s3_key && photo.photo_type);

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
  } catch {}

  if (!resp.ok) {
    throw new Error(json?.message || `Request failed (${resp.status})`);
  }

  return json;
};

const formatAnyDate = (dateString) => {
  if (!dateString) return '';

  const date = new Date(dateString);

  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const formatAnyTime = (dateString) => {
  if (!dateString) return '';

  const date = new Date(dateString);

  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

  /* -------------------------
   * Save / export logic
   * ------------------------- */

  /**
   * Saves the edited form.
   *
   * High-level flow:
   * 1. block save if read-only
   * 2. validate required basics
   * 3. clean customer contacts
   * 4. upload new images
   * 5. diff against original data
   * 6. split visit header updates vs detail updates
   * 7. PATCH both endpoints if needed
   * 8. refresh local state
   */

const handleSave = async () => {
    try {
      if (!canEdit) {
        Alert.alert('Info', 'This form is read only.');
        return;
      }

      if (!local) {
        Alert.alert('Error', 'Nothing to save.');
        return;
      }

      if (!local.id && !local.visit_id) {
        Alert.alert('Error', 'Missing form id.');
        return;
      }

      setSaving(true);

      const preparedLocal = {
        ...local,
        customer_contacts: cleanCustomerContacts(customerContacts),
      };

      let withUploadedImages;

      try {
        withUploadedImages = await uploadNewImages(preparedLocal);
      } catch (uploadErr) {
        console.error('FAILED AT uploadNewImages:', uploadErr);
        Alert.alert('Upload failed', String(uploadErr?.message ?? uploadErr));
        return;
      }

      const original = {
        ...(data ?? {}),
        customer_contacts: cleanCustomerContacts(
          parseCustomerContacts(data?.customer_contacts)
        ),
      };

      const protectedCols = new Set([
        'id',
        'user_id',
        'form_id',
        'form_type',
        'created_at',
        'updated_at',
        'deleted_at',
        'visit_id',
        'is_draft',
        'visit_form_type',
        'product_id',
        'product_name',
        'product_type',
        'brand_name',
        'serial_numbers',
        'customer_id',
        'visited_at',
        'visit_type',
        'sales_category',
        'users_json',
        'photos',
        'resolvedImageUrls',
      ]);

      const normalize = (value) => {
        if (value instanceof Date) return value.toISOString();
        if (value === null || typeof value === 'undefined') return null;

        if (typeof value === 'string') {
          return value.trim();
        }

        try {
          return JSON.stringify(value);
        } catch {
          return String(value);
        }
      };

      const updates = {};

      for (const key of Object.keys(withUploadedImages)) {
        if (protectedCols.has(key)) continue;
        if (isHiddenKey(key)) continue;

        const newValue = withUploadedImages[key];
        const oldValue = original[key];

        if (normalize(newValue) !== normalize(oldValue)) {
          updates[key] =
            newValue instanceof Date ? newValue.toISOString() : newValue;
        }
      }

      const visitUpdates = {};
      const detailUpdates = {};

      for (const [key, value] of Object.entries(updates)) {
        if (VISIT_EDITABLE_FIELDS.has(key)) {
          visitUpdates[key] = value;
        } else {
          detailUpdates[key] = value;
        }
      }

      const token = await AsyncStorage.getItem('token');

      const visitId = withUploadedImages.visit_id || withUploadedImages.id;

      if (!visitId) {
        throw new Error('Missing visit id.');
      }

      const formType = getFormType(withUploadedImages);

      if (!formType) {
        throw new Error('Missing form type.');
      }

      const detailType =
        formType === 'technician_activity'
          ? 'activity'
          : formType === 'technician_service'
            ? 'service'
            : 'sales';

      if (Object.keys(visitUpdates).length > 0) {
        await patchJson(
          `${apiHost}/api/visits/${encodeURIComponent(visitId)}/visit`,
          visitUpdates,
          token
        );
      }

      if (Object.keys(detailUpdates).length > 0) {
        await patchJson(
          `${apiHost}/api/visits/${encodeURIComponent(visitId)}/${detailType}`,
          detailUpdates,
          token
        );
      }

      const rawPhotoPayload = buildPhotoSyncPayload(data, withUploadedImages);

      const hasPhotoChanges =
        rawPhotoPayload.delete_photo_ids.length > 0 ||
        rawPhotoPayload.new_photos.length > 0;

      if (hasPhotoChanges) {
        const userId = await AsyncStorage.getItem('user_id');

        const photoPayload = {
          ...rawPhotoPayload,
          user_id: userId,
          form_type: detailType,
        };

        await patchJson(
          `${apiHost}/api/visits/${encodeURIComponent(visitId)}/photos`,
          photoPayload,
          token
        );
      }

      setLocal(withUploadedImages);
      setCustomerContacts(parseCustomerContacts(withUploadedImages.customer_contacts));

      await resolveExistingImages(withUploadedImages);
      await safeOnSave(withUploadedImages);

      Alert.alert('Success', 'Form updated successfully.');
    } catch (err) {
      console.error('Save failed at final catch:', err);
      console.error('Stack:', err?.stack);
      Alert.alert('Save failed', err?.message ?? String(err));
    } finally {
      setSaving(false);
    }
  };
  
  const buildPhotoSummaryRowsForExcel = (photos = []) => {
    const grouped = groupPhotosByType(photos);

    const rows = [];

    for (const photoType of allowedPhotoTypes) {
      const items = grouped[photoType] || [];

      if (!items.length) continue;

      rows.push({
        Field: titleCase(photoType),
        Value: `${items.length} photo(s) - see Photos sheet`,
      });
    }

    return rows;
  };

  const buildPhotoLinkRowsForExcel = (photos = []) => {
    const grouped = groupPhotosByType(photos);

    const rows = [];

    for (const photoType of allowedPhotoTypes) {
      const items = grouped[photoType] || [];

      for (let index = 0; index < items.length; index++) {
        const photo = items[index];

        const url = photo.s3_key
          ? `${API_BASE}/api/uploads/image/open?key=${encodeURIComponent(photo.s3_key)}`
          : null;

        rows.push({
          PhotoType: titleCase(photoType),
          PhotoNo: index + 1,
          Link: url ? `Open Photo ${index + 1}` : '-',
          Hyperlink: url,
          S3Key: photo.s3_key || '-',
        });
      }
    }

    return rows;
  };

  /**
   * Builds printable HTML used to export the form into a PDF.
   * Includes special formatting for users_json and customer_contacts.
   */
   const buildRowsForExcel = async (obj) => {
    const normalRows = Object.keys(obj)
      .filter((k) => k !== 'photos')
      .map((k) => {
        let displayValue = '';

        if (k === 'users_json') {
          try {
            const users =
              typeof obj[k] === 'string' ? JSON.parse(obj[k]) : obj[k];

            displayValue =
              Array.isArray(users) && users.length > 0
                ? users
                    .map(
                      (u, i) =>
                        `${i + 1}. ${u.nama || '-'} (${u.jabatan || '-'})`
                    )
                    .join('\n')
                : '-';
          } catch {
            displayValue = '-';
          }
        } else if (k === 'customer_contacts') {
          try {
            const contacts = parseCustomerContacts(obj[k]);

            displayValue = contacts.length
              ? contacts
                  .map(
                    (u, i) =>
                      `${i + 1}. ${u.nama || '-'} (${u.jabatan || '-'})`
                  )
                  .join('\n')
              : '-';
          } catch {
            displayValue = '-';
          }
        } else if (obj[k] && typeof obj[k] === 'object' && obj[k].__new) {
          displayValue = '(new image)';
        } else if (Array.isArray(obj[k])) {
          displayValue = obj[k].join(', ');
        } else if (typeof obj[k] === 'object' && obj[k] !== null) {
          try {
            displayValue = JSON.stringify(obj[k]);
          } catch {
            displayValue = String(obj[k]);
          }
        } else {
          displayValue = obj[k] ?? '';
        }

        return {
          Field: titleCase(k),
          Value: String(displayValue),
        };
      });

    const photoSummaryRows = buildPhotoSummaryRowsForExcel(obj.photos || []);
    return [...normalRows, ...photoSummaryRows];
  };

  const exportFormToExcel = async (obj) => {
  try {
    const rows = await buildRowsForExcel(obj);
    const photoRows = buildPhotoLinkRowsForExcel(obj.photos || []);

    const worksheet = XLSX.utils.json_to_sheet(rows);

    Object.keys(worksheet).forEach((cell) => {
      if (cell[0] === '!') return;

      worksheet[cell].s = {
        alignment: {
          wrapText: true,
          vertical: 'top',
        },
      };
    });

    worksheet["!cols"] = [
      { wch: 30 },
      { wch: 100 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Form Export");

    if (photoRows.length > 0) {
      const photoSheetRows = photoRows.map((row) => ({
        PhotoType: row.PhotoType,
        PhotoNo: row.PhotoNo,
        Link: row.Link,
        S3Key: row.S3Key,
      }));

      const photoWorksheet = XLSX.utils.json_to_sheet(photoSheetRows);

      photoRows.forEach((row, index) => {
        if (!row.Hyperlink) return;

        const excelRow = index + 2; // row 1 is header
        const cellAddress = `C${excelRow}`; // Link column

        photoWorksheet[cellAddress].l = {
          Target: row.Hyperlink,
          Tooltip: row.Hyperlink,
        };
      });

      photoWorksheet["!cols"] = [
        { wch: 25 },
        { wch: 10 },
        { wch: 20 },
        { wch: 100 },
      ];

      XLSX.utils.book_append_sheet(workbook, photoWorksheet, "Photos");
    }

    const excelBase64 = XLSX.write(workbook, {
      type: "base64",
      bookType: "xlsx",
    });

    const fileName = `form-export-${obj.visit_type || "form"}-${obj.id || Date.now()}.xlsx`;
    const fileUri = FileSystem.documentDirectory + fileName;

    await FileSystem.writeAsStringAsync(fileUri, excelBase64, {
      encoding: "base64",
    });

    if (!(await Sharing.isAvailableAsync())) {
      alert("Sharing is not available on this device");
      return;
    }

    await Sharing.shareAsync(fileUri, {
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      dialogTitle: "Export Form Data",
      UTI: "com.microsoft.excel.xlsx",
    });
  } catch (error) {
    console.error(error);
    alert("Failed to export Excel file");
  }
};

  /**
   * Exports the current form data as a PDF and opens the share sheet.
   */
    const handleDownload = async () => {
    try {
      if (!local) {
        return Alert.alert('Nothing to export');
      }

      await exportFormToExcel({
        ...local,
        customer_contacts: cleanCustomerContacts(customerContacts),
      });

    } catch (err) {
      console.error('Export failed', err);

      Alert.alert(
        'Export failed',
        String(err?.message ?? err)
      );
    }
  };

  const getFormTitle = (visitType) => {
  switch (visitType) {
    case 'sales':
      return 'Sales Visit';

    case 'technician_activity':
      return 'Technician Activity';

    case 'technician_service':
      return 'Technician Service';

    default:
      return visitType;
  }
};



  /* -------------------------
   * Render
   * ------------------------- */

  /**
   * Empty state when there is no local record to display.
   */
  if (!local) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
        <LinearGradient
          colors={['#60A5FA', '#3B82F6']}
          style={[styles.topSection, { paddingTop: insets.top }]}
        />
        <View style={[styles.bottomSection, { justifyContent: 'center', alignItems: 'center' }]}>
          <Text style={{ color: '#666' }}>No data to display.</Text>
          <TouchableOpacity style={[styles.smallBtn, { marginTop: 12 }]} onPress={safeOnCancel}>
            <Text style={styles.smallBtnText}>Go back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  /**
   * Main screen render:
   * - header
   * - optional read-only banner
   * - dynamic fields
   * - action buttons
   */
  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
      <ImageBackground
        source={DetailHeader}
        style={[
          styles.topSection,
          {
            paddingTop: insets.top,
            height: insets.top + 200,
            backgroundColor: '#0136A7',
          },
        ]}
        resizeMode="contain"
      >
        <View style={styles.headerContent}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Ionicons
              name="chevron-back-outline"
              size={35}
              color="white"
            />
          </TouchableOpacity>

          <Text style={styles.headerText}>
            Form Details
          </Text>
        </View>
      </ImageBackground>

      <View style={styles.bottomSection}>
         
          <Image
            source={TopPattern}
            style={styles.topPattern}
            resizeMode="cover"
          />

          <Image
            source={BottomWave}
            style={styles.bottomWave}
            resizeMode="cover"
          />

        <KeyboardAwareScrollView
          contentContainerStyle={styles.formContainer}
          keyboardShouldPersistTaps="handled"
          enableResetScrollToCoords={false}
        >
       
        <View style={styles.cardWrapper}>
          <View style={styles.card}>

            {/* Top Row */}
            <View style={styles.headerRow}>
              <View>
              <View style={styles.statusBadge}>
                <Ionicons
                  name="checkmark-circle"
                  size={18}
                  color="#1B9C52"
                />
                <Text style={styles.statusText}>SUBMITTED</Text>
              </View>

              <View style={styles.content}>
                <Text style={styles.title}>
                  {getFormTitle(local.visit_type)}
                </Text>

                <Text style={styles.subtitle}>
                  Submitted on {formatAnyDate(local.visited_at)}, {formatAnyTime(local.visited_at)}
                </Text>

                <Text style={styles.user}>
                  by {local.user_name}
                </Text>
              </View>
              </View>

              <View style={styles.iconContainer}>
                <Ionicons
                  name="document-text-outline"
                  size={35}
                  color="#18A558"
                />
              </View>
            </View>
           </View>
          </View>

          {local.users_json &&
            renderUsersField(
              typeof local.users_json === 'string'
                ? JSON.parse(local.users_json)
                : local.users_json
            )}
          
          {renderDetailSections()}
       

          <View style={styles.buttonRow}>
            <TouchableOpacity onPress={handleDownload} style={styles.downloadBtn} disabled={saving}>
              <Text style={styles.downloadText}>Download</Text>
            </TouchableOpacity>

            {canEdit && (
              <TouchableOpacity onPress={handleSave} style={styles.saveBtn} disabled={saving}>
                {saving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.saveText}>Save</Text>
                )}
              </TouchableOpacity>
            )}

            <TouchableOpacity onPress={safeOnCancel} style={styles.cancelBtn} disabled={saving}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAwareScrollView>
      </View>
    </SafeAreaView>
  );
}

/* -------------------------
 * Styles
 * ------------------------- */
const styles = StyleSheet.create({
  safeArea: {flex: 1, backgroundColor: 'white'},
  topSection: {
    justifyContent: 'flex-start',
    paddingHorizontal: 24,
    paddingBottom: 18,
  },
  imageWrapper: {
    position: 'relative',
    width: '100%',
    height: 260,
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageLoader: {
    position: 'absolute',
    zIndex: 2,
  },
  readOnlyImage: {
    width: '100%',
    height: 260,
    borderRadius: 10,
    backgroundColor: '#F9FAFB',
  },
  headerText: {
    color: 'white',
    fontSize: 28,
    fontWeight: '700',
    marginBottom: 0,
    marginLeft: 10
  },
  bottomSection: {
    flex: 1,
    backgroundColor: '#F6FAFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    // overflow: 'hidden',
    borderWidth: 1,
    borderBottomWidth: 0,
    marginTop: -50,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 24,
    shadowOffset: {
        width: 0,
        height: -6,
    },
  },
  topPattern: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: 220,
    opacity: 0.35,
  },
  bottomWave: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    width: '100%',
    height: 220,
    opacity: 0.35,
  },
  formContainer: {
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 40,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
    alignItems: 'center',
  },
  headerId: {fontSize: 14, fontWeight: '700', color: '#0F172A'},
  headerType: {fontSize: 12, color: '#6B7280', textTransform: 'lowercase'},
  readOnlyBanner: {
    backgroundColor: '#74C365',
    borderColor: '#74C365',
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 20,
    marginBottom: 16,
    flexDirection: 'row',
    gap: 5,
    width: 150,
    marginLeft: 20,
    marginTop: 20
  },
  bodyBg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '100%',
    width: '100%',
    opacity: 0.55,
  },
  readOnlyBannerText: {
    color: '#0B6623',
    fontWeight: '700',
    fontSize: 15
  },
  row: {marginBottom: 18},
  labelRow: {flexDirection: 'row', alignItems: 'center', marginBottom: 8},
  label: {fontSize: 14, fontWeight: '600', color: '#1E40AF', marginBottom: 8},
  required: {color: '#D92D20', marginLeft: 6, fontWeight: '700'},
  formInput: {
    borderBottomWidth: 1,
    borderBottomColor: '#CBD5E1',
    paddingVertical: 10,
    color: '#0F172A',
    fontSize: 15,
  },
  disabledInput: {
    color: '#6B7280',
    backgroundColor: '#F8FAFC',
  },
  inputText: {color: '#111827', fontSize: 15},
  readOnlyBox: {
    borderRadius: 12,
    backgroundColor: '#FBFBFC',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#EEF2F6',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.02,
    shadowRadius: 4,
    elevation: 1,
  },
  readOnlyText: {
    color: '#374151',
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '600',
  },
  imageFieldBoxOld: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    padding: 8,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  readOnlyImage: {
    width: '100%',
    height: 220,
    borderRadius: 12,
  },
  smallBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#E5E7EB',
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  smallBtnText: { fontSize: 13, color: '#374151' },
  contactCard: {
    backgroundColor: '#FBFBFC',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  contactTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 8,
  },
  addContactBtn: {
    backgroundColor: '#DBEAFE',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  addContactText: {
    color: '#1D4ED8',
    fontWeight: '700',
  },
  removeContactBtn: {
    marginTop: 10,
    backgroundColor: '#FEE2E2',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  removeContactText: {
    color: '#B91C1C',
    fontWeight: '700',
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 22,
  },
  downloadBtn: {
    flex: 1,
    backgroundColor: '#3B82F6',
    paddingVertical: 12,
    marginRight: 8,
    borderRadius: 30,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#EDEFF2',
  },
  downloadText: { color: 'white', fontWeight: '700' },
  saveBtn: {
    flex: 1,
    paddingVertical: 12,
    marginHorizontal: 8,
    borderRadius: 30,
    alignItems: 'center',
    backgroundColor: '#63bf3c',
    justifyContent: 'center',
  },
  saveText: { color: '#fff', fontWeight: '700' },
  cancelBtn: {
    flex: 1,
    backgroundColor: 'red',
    paddingVertical: 12,
    marginLeft: 8,
    borderRadius: 30,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#EDEFF2',
  },
  cancelText: { color: 'white', fontWeight: '700' },
  headerContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',      // vertically centers icon + text
    paddingHorizontal: 0,
    paddingBottom: 40,            // adjust until it looks right
  },

 card: {
  backgroundColor: '#FFF',
  borderRadius: 22,
  paddingVertical: 22,
  paddingLeft: 10,
  paddingRight: 20,

  alignSelf: 'center',
  width: '100%',
  minHeight: 210,

  borderWidth: 1,
  borderColor: '#EEF3F8',

  shadowColor: '#0B1F3A',
  shadowOpacity: 0.16,
  shadowRadius: 22,
  shadowOffset: {
    width: 0,
    height: 12,
  },
  elevation: 34,

},

headerRow: {
  flexDirection: 'row',
  alignItems: 'flex-start',
},

leftSection: {
  flex: 1,
  paddingRight: 20,
},


statusBadge: {
  flexDirection: 'row',
  alignItems: 'center',
  alignSelf: 'flex-start',

  backgroundColor: '#E6F7EC',

  paddingHorizontal: 14,
  paddingVertical: 7,

  borderRadius: 999,
},

statusText: {
  marginLeft: 8,
  color: '#148A45',
  fontWeight: '800',
  fontSize: 13,
  letterSpacing: 0.5,
},

iconContainer: {
  width: 74,
  height: 74,
  borderRadius: 22,
  backgroundColor: '#EEF9F2',
  justifyContent: 'center',
  alignItems: 'center',  
},

content: {
  marginTop: 26,
},

title: {
  fontSize: 22,
  fontWeight: '800',
  color: '#0B1F3A',
  lineHeight: 34,
},

subtitle: {
  marginTop: 14,
  color: 'black',
  fontSize: 14,
  lineHeight: 22,
  flexShrink: 1
},

user: {
  marginTop: 6,
  color: 'black',
  fontSize: 14,
  lineHeight: 22,
},

cardWrapper: {
  width: '100%',
  paddingHorizontal: 0,
  marginTop: 18,
  marginBottom: 20,
},

});