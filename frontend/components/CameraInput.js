import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  StyleSheet,
  Alert,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';

/* --------------------------------------------------
 * Helper Functions
 * -------------------------------------------------- */

/**
 * Convert image picker result into a clean reusable object:
 * {
 *   uri,
 *   fileName,
 *   type
 * }
 */
function ensureAssetShape(asset) {
  if (!asset) return null;

  // Support string URI or object asset
  const uri = typeof asset === 'string' ? asset : asset.uri ?? asset;

  // Try to detect filename
  let name = asset?.fileName ?? asset?.name;

  if (!name && typeof uri === 'string') {
    const parts = uri.split('/');
    name = parts[parts.length - 1].split('?')[0];
  }

  // Try to detect mime type
  let type = asset?.mimeType ?? asset?.type;

  if (!type && name) {
    const ext = name.split('.').pop()?.toLowerCase();

    if (ext === 'jpg' || ext === 'jpeg') type = 'image/jpeg';
    else if (ext === 'png') type = 'image/png';
    else if (ext === 'heic') type = 'image/heic';
    else if (ext === 'webp') type = 'image/webp';
  }

  return {
    uri,
    fileName: name,
    type,
  };
}

/**
 * Ask user for camera + gallery permissions
 */
async function requestPermissions() {
  const cam = await ImagePicker.requestCameraPermissionsAsync();
  const media = await ImagePicker.requestMediaLibraryPermissionsAsync();

  return {
    camera: cam.status,
    media: media.status,
  };
}

/* --------------------------------------------------
 * Main Component
 * -------------------------------------------------- */

const CameraInput = ({
  title = 'Photo',

  // single = one image only
  // multiple = many images
  mode = 'single',

  // max images allowed for multiple mode
  maxFiles = 1,

  // single image preview
  image = null,

  // multiple image previews
  images = [],

  // callback for single image mode
  onImageSelected,

  // callback for multiple image mode
  onImagesSelected,

  // show red star beside title
  required = true,

  // if true = gallery only, no camera
  galleryOnly = false,
}) => {
  /* --------------------------------------------------
   * Derived values
   * -------------------------------------------------- */

  // Check if component is in multiple mode
  const isMultiple = mode === 'multiple';

  // Get preview image URI for single mode
  const previewUri =
    image && (typeof image === 'string' ? image : image.uri)
      ? typeof image === 'string'
        ? image
        : image.uri
      : null;

  // Normalize images array
  const normalizedImages = Array.isArray(images)
    ? images.map(ensureAssetShape).filter(Boolean)
    : [];

  // Remaining image slots
  const remainingSlots = Math.max(maxFiles - normalizedImages.length, 0);

  /* --------------------------------------------------
   * Camera picker
   * -------------------------------------------------- */

  const pickFromCamera = async () => {
    try {
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,

        // Only allow crop in single mode
        allowsEditing: !isMultiple,

        aspect: [4, 3],
        quality: 0.8,
      });

      if (result?.canceled) return;

      const picked = result.assets?.[0] ?? result;
      const normalized = ensureAssetShape(picked);

      if (!normalized) return;

      // MULTIPLE MODE
      if (isMultiple) {
        // Stop if max reached
        if (normalizedImages.length >= maxFiles) {
          Alert.alert('Batas Tercapai', `Maksimal ${maxFiles} foto.`);
          return;
        }

        // Add image into existing array
        onImagesSelected?.([
          ...normalizedImages,
          normalized,
        ]);
      }

      // SINGLE MODE
      else {
        onImageSelected?.(normalized);
      }
    } catch (err) {
      console.warn('Camera error:', err);
      Alert.alert('Error', 'Gagal membuka kamera.');
    }
  };

  /* --------------------------------------------------
   * Gallery picker
   * -------------------------------------------------- */

  const pickFromLibrary = async () => {
    try {
      // If full already
      if (isMultiple && remainingSlots <= 0) {
        Alert.alert('Batas Tercapai', `Maksimal ${maxFiles} foto.`);
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,

        // Multi select only for multiple mode
        allowsMultipleSelection: isMultiple,

        // Limit how many user can add
        selectionLimit: isMultiple ? remainingSlots : 1,

        allowsEditing: !isMultiple,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (result?.canceled) return;

      const pickedAssets = (result.assets || [])
        .map(ensureAssetShape)
        .filter(Boolean);

      // MULTIPLE MODE
      if (isMultiple) {
        const nextImages = [
          ...normalizedImages,
          ...pickedAssets,
        ].slice(0, maxFiles);

        onImagesSelected?.(nextImages);
      }

      // SINGLE MODE
      else {
        const first = pickedAssets[0];
        if (first) onImageSelected?.(first);
      }
    } catch (err) {
      console.warn('Library picker error:', err);
      Alert.alert('Error', 'Gagal membuka galeri.');
    }
  };

  /* --------------------------------------------------
   * Open picker menu
   * -------------------------------------------------- */

  const openPicker = async () => {
    try {
      const { camera, media } = await requestPermissions();

      // If no permission
      if (media !== 'granted' || (!galleryOnly && camera !== 'granted')) {
        Alert.alert(
          'Permission required',
          'Camera and media permissions are needed.'
        );
        return;
      }

      // Gallery only mode
      if (galleryOnly) {
        pickFromLibrary();
        return;
      }

      // Show option popup
      Alert.alert('Pilih Sumber Gambar', null, [
        { text: 'Kamera', onPress: pickFromCamera },
        { text: 'Galeri', onPress: pickFromLibrary },
        { text: 'Batal', style: 'cancel' },
      ]);
    } catch (err) {
      console.warn('Permission error:', err);
      Alert.alert('Error', 'Tidak dapat mengakses kamera/galeri.');
    }
  };

  /* --------------------------------------------------
   * Remove image by index
   * -------------------------------------------------- */

  const removeImageAtIndex = (index) => {
    if (!isMultiple) {
      onImageSelected?.(null);
      return;
    }

    const nextImages = normalizedImages.filter(
      (_, i) => i !== index
    );

    onImagesSelected?.(nextImages);
  };

  /* --------------------------------------------------
   * SINGLE MODE UI
   * -------------------------------------------------- */

  const renderSingleMode = () => {
    return (
      <View style={styles.singleModeContainer}>
        {previewUri ? (
          <View style={styles.photoCard}>
            <Image
              source={{ uri: previewUri }}
              style={styles.photoPreview}
              resizeMode="cover"
            />

            <View style={styles.photoActions}>
              <TouchableOpacity
                style={styles.changePhotoBtn}
                onPress={openPicker}
                activeOpacity={0.8}
              >
                <Ionicons
                  name="camera-outline"
                  size={18}
                  color="#2563EB"
                />
                <Text style={styles.changePhotoText}>
                  Ganti Foto
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.deletePhotoBtn}
                onPress={() => removeImageAtIndex(0)}
                activeOpacity={0.8}
              >
                <Ionicons
                  name="trash-outline"
                  size={18}
                  color="#DC3545"
                />
                <Text style={styles.deletePhotoText}>
                  Hapus Foto
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.singleButton}
            onPress={openPicker}
            activeOpacity={0.8}
          >
            <Ionicons
              name="camera-outline"
              size={28}
              color="#FFFFFF"
            />
            <Text style={styles.singleButtonText}>
              Ambil Foto
            </Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  /* --------------------------------------------------
   * SMALL GRID MODE
   * For maxFiles = 2 or 5
   * -------------------------------------------------- */
    const renderSmallGrid = (columns) => {
      const cells = [];
      const fileLimit = Number(maxFiles);

      for (let i = 0; i < fileLimit; i++) {
        const img = normalizedImages[i];

        const isAddSlot =
          !img && i === normalizedImages.length;

        cells.push(
          <View
            key={i}
            style={[
              styles.gridCell,
              { width: `${100 / columns}%` },
            ]}
          >
            {img ? (
              <View style={styles.gridImageWrapper}>
                <Image
                  source={{ uri: img.uri }}
                  style={styles.gridImage}
                />

                <TouchableOpacity
                  style={styles.removeButton}
                  onPress={() => removeImageAtIndex(i)}
                >
                  <Ionicons name="close" size={14} color="#fff" />
                </TouchableOpacity>
              </View>
            ) : isAddSlot ? (
              <TouchableOpacity
                style={styles.addSlot}
                onPress={openPicker}
              >
                <Ionicons name="add" size={28} color="#3B82F6" />
              </TouchableOpacity>
            ) : (
              <View style={styles.emptySlot} />
            )}
          </View>
        );
      }

      return <View style={styles.gridContainer}>{cells}</View>;
    };

  /* --------------------------------------------------
   * LARGE UPLOAD MODE
   * For maxFiles = 20+
   * -------------------------------------------------- */

  const renderLargeUploadMode = () => {
    return (
      <View>
        {/* Help text */}
        <Text style={styles.helperText}>
          Pilih dari galeri (foto only)
        </Text>

        {/* Upload button */}
        <TouchableOpacity
          style={styles.largeUploadButton}
          onPress={openPicker}
        >
          <Ionicons
            name="images-outline"
            size={26}
            color="#3B82F6"
          />

          <Text style={styles.largeUploadButtonText}>
            {normalizedImages.length > 0
              ? 'Tambah Foto'
              : 'Pilih Foto'}
          </Text>
        </TouchableOpacity>

        {/* Counter */}
        <Text style={styles.counterText}>
          {normalizedImages.length}/{maxFiles} foto dipilih
        </Text>

        {/* Thumbnails */}
        {normalizedImages.length > 0 && (
          <View style={styles.thumbnailWrap}>
            {normalizedImages.map((img, index) => (
              <View
                key={`${img.uri}-${index}`}
                style={styles.thumbItem}
              >
                <Image
                  source={{ uri: img.uri }}
                  style={styles.thumbImage}
                />

                <TouchableOpacity
                  style={styles.removeButton}
                  onPress={() =>
                    removeImageAtIndex(index)
                  }
                >
                  <Ionicons
                    name="close"
                    size={14}
                    color="#fff"
                  />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}
      </View>
    );
  };

  /* --------------------------------------------------
   * MULTIPLE MODE SWITCHER
   * -------------------------------------------------- */

  const renderMultiMode = () => {
    const fileLimit = Number(maxFiles);

    // 20 uploads = one large upload box
    if (fileLimit >= 20) {
      return renderLargeUploadMode();
    }

    // 1 file = 1 box
    if (fileLimit === 1) {
      return renderSmallGrid(1);
    }

    // 2 files = 2 boxes
    if (fileLimit === 2) {
      return renderSmallGrid(2);
    }

    // 3, 4, 5 files = grid with 3 columns
    return renderSmallGrid(3);
  };

  /* --------------------------------------------------
   * Final Render
   * -------------------------------------------------- */

  return (
    <View style={styles.container}>
      {/* Title */}
      {
        <View style={styles.sectionHeader}>
                <View style={styles.accentBar} />
                <Text style={styles.sectionTitle}>{title} <Text style={{ color: 'red' }}>*</Text></Text>
        </View>
      }

      {/* Render correct mode */}
      {isMultiple
        ? renderMultiMode()
        : renderSingleMode()}
    </View>
  );
};

/* --------------------------------------------------
 * Styles
 * -------------------------------------------------- */

const styles = StyleSheet.create({
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    marginTop: 16
  },
  removeButton: {
  position: 'absolute',
  top: 6,
  right: 6,

  width: 32,
  height: 32,
  borderRadius: 16,

  backgroundColor: 'rgba(0, 0, 0, 0.65)',

  alignItems: 'center',
  justifyContent: 'center',

  zIndex: 10,
  elevation: 5,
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

  container: {
    marginVertical: 10,
    paddingHorizontal: 0,
    marginBottom: 10,
  },

  title: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 10,
  },

  required: {
    color: 'red',
  },

  helperText: {
    fontSize: 13,
    color: '#6B7280',
    marginBottom: 10,
  },

  counterText: {
    marginTop: 10,
    fontSize: 13,
    color: '#6B7280',
    fontWeight: '500',
  },

  /* Single Mode */

  singleButtonText: {
    color: '#fff',
    marginTop: 6,
    fontWeight: '500',
  },

  singlePreview: {
    width: 140,
    height: 120,
    borderRadius: 12,
  },

  /* Grid */
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -4,
  },

  gridCell: {
    paddingHorizontal: 4,
    marginBottom: 8,
  },

  gridImageWrapper: {
    position: 'relative',
  },

  gridImage: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 12,
    backgroundColor: '#E5E7EB',
  },

  emptySlot: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 12,
    backgroundColor: '#F3F4F6',
  },

  addSlot: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#93C5FD',
    justifyContent: 'center',
    alignItems: 'center',
  },

  /* Large Mode */
  largeUploadButton: {
    minHeight: 56,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#93C5FD',
    backgroundColor: '#EFF6FF',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },

  largeUploadButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#3B82F6',
  },

  thumbnailWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 12,
    marginHorizontal: -4,
  },

  thumbItem: {
    width: '25%',
    paddingHorizontal: 4,
    marginBottom: 8,
  },

  thumbImage: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 10,
  },


singleButtonText: {
  color: '#FFFFFF',
  fontSize: 16,
  fontWeight: '700',
},

photoPreview: {
  width: '100%',
  height: 190,
  borderRadius: 14,
},

photoActions: {
  flexDirection: 'row',
  gap: 10,
  marginTop: 12,
},

changePhotoBtn: {
  flex: 1,
  minHeight: 48,
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 7,
  borderWidth: 1.5,
  borderColor: '#2563EB',
  borderRadius: 12,
  backgroundColor: '#EFF6FF',
  paddingHorizontal: 10,
},

changePhotoText: {
  color: '#2563EB',
  fontSize: 14,
  fontWeight: '700',
  flexShrink: 1,
},

deletePhotoBtn: {
  flex: 1,
  minHeight: 48,
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 7,
  borderWidth: 1.5,
  borderColor: '#DC3545',
  borderRadius: 12,
  backgroundColor: '#FFF5F5',
  paddingHorizontal: 10,
},

deletePhotoText: {
  color: '#DC3545',
  fontSize: 14,
  fontWeight: '700',
  flexShrink: 1,
},

singleModeContainer: {
  width: '100%',
  minHeight: 110,
  marginTop: 12,
  marginBottom: 20,
},

singleButton: {
  width: '95%',
  minHeight: 140,
  alignSelf: 'center',
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 10,
  backgroundColor: '#3B82F6',
  borderRadius: 18,
},

photoCard: {
  width: '95%',
  alignSelf: 'center',
  backgroundColor: '#FFFFFF',
  borderRadius: 18,
  padding: 12,
},
});

export default CameraInput;