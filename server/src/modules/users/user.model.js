import mongoose from "mongoose";

import { ROLES, ROLE_VALUES } from "../../constants/roles.js";

// user schema
const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    minLength: 2,
    maxLength: 50,
  },

  employeeCode: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    uppercase: true,
  },

  email: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true,
    match: [/^[^\s@]+@pgel\.in$/, "Only @pgel.in email addresses are allowed"],
  },

  passwordHash: {
    type: String,
    required: true,
    select: false,
  },

  // A password reset invalidates sessions and remembered devices together.
  authVersion: { type: Number, default: 0, select: false },
  resetDigest: { type: String, select: false, index: true, sparse: true },
  resetExpiresAt: { type: Date, select: false },
  resetRequestedAt: { type: Date, select: false },

  role: {
    type: String,
    enum: ROLE_VALUES,
    default: ROLES.OPERATIONS,
    required: true,
  },

  designation: {
    type: String,
    required: true,
    trim: true,
    maxLength: 100,
  },

  assignedLocations: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: "Location",
  }], 

  assignedPlants: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: "Plant"
  }],

  isActive: {
    type: Boolean,
    default: true
  }, 

  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null
  },

  lastLoginAt: {
    type: Date,
    default: null
  }
}, {
    timestamps: true,

    collection: "users",

    toJSON: {
        transform: function(document, result) {
            delete result.passwordHash;
            delete result.authVersion;
            delete result.resetDigest;
            delete result.resetExpiresAt;
            delete result.resetRequestedAt;
            delete result.__v;
            return result;
        }
    }
});

// create mongoose model from the schema
const User = mongoose.model("User", userSchema);

export default User;
